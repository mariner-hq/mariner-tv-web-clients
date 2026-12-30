import * as v from 'valibot'
import { endpoints as api } from './endpoints.ts'
import { RequestError, type transport } from './transport.ts'

type Client = ReturnType<typeof transport>
const seconds = v.pipe(v.number(), v.minValue(0))
const state = v.object({ position_seconds: seconds, duration_seconds: seconds, completed: v.boolean() })
const snapshot = v.object({
  viewer_id: v.string(), version: v.number(), outcome: v.string(), state: v.nullable(state),
  revision: v.pipe(v.number(), v.safeInteger(), v.minValue(0)), transport_read_only: v.boolean(),
  launch_id: v.nullish(v.string()),
})
type Snapshot = v.InferOutput<typeof snapshot>
type Sample = Pick<v.InferOutput<typeof state>, 'position_seconds' | 'duration_seconds'>

function mutationId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = ((bytes[6] ?? 0) & 15) | 64
  bytes[8] = ((bytes[8] ?? 0) & 63) | 128
  return Array.from(bytes, (n, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + (256 + n).toString(16).slice(1)).join('')
}

function interrupted(error: unknown) {
  return error instanceof TypeError || (error instanceof RequestError && [502, 503, 504].includes(error.status))
}

function writer(client: Client, id: string, initial: Snapshot, active: () => boolean) {
  const { viewer_id: expected_viewer, launch_id } = initial
  let latest = initial
  let lost = false
  let replay = !!initial.state?.completed
  function mutation(sample: Sample) {
    return { ...sample, mutation_id: mutationId(), expected_viewer, launch_id, base_revision: latest.revision,
      intent: replay ? 'replay' : 'progress' }
  }
  let pending: ReturnType<typeof mutation> | undefined
  async function send(body: ReturnType<typeof mutation>) {
    pending = body
    const result = await client.read(snapshot, api.sync, { id, body }).catch((error: unknown) => {
      if (error instanceof RequestError && [401, 403, 404, 409].includes(error.status)) lost = true
      if (error instanceof RequestError && error.status === 422) pending = undefined
      throw error
    })
    if (result.version !== 1 || result.viewer_id !== expected_viewer || !result.transport_read_only ||
        !['applied', 'duplicate', 'below_floor'].includes(result.outcome)) {
      lost = true
      throw Error('Playback changed')
    }
    pending = undefined
    latest = result
    if (result.outcome !== 'below_floor') replay = false
  }
  return async (sample: Sample) => {
    if (lost || !launch_id) throw Error('Playback superseded')
    // The server might have committed a write whose response never arrived.
    // Resolve its immutable receipt before assigning a revision to a newer sample.
    const previous = pending
    if (previous) {
      await send(previous)
      if (previous.position_seconds === sample.position_seconds && previous.duration_seconds === sample.duration_seconds) return
    }
    const body = mutation(sample)
    try { await send(body) }
    catch (error) {
      // After Back there is no next checkpoint to reconcile a lost receipt.
      if (active() || !interrupted(error)) throw error
      await send(body)
    }
  }
}

async function optional<T>(operation: Promise<T>) {
  try { return await operation }
  catch (error) {
    if (error instanceof RequestError && error.status === 404) return undefined
    throw error
  }
}

function resetAction(client: Client, id: string, data: Snapshot) {
  const { viewer_id: expected_viewer, revision: base_revision } = data
  const body = { intent: 'reset', expected_viewer, base_revision, mutation_id: mutationId() }
  return async () => {
    const result = await client.read(snapshot, api.sync, { id, body })
    if (result.version !== 1 || result.viewer_id !== expected_viewer || result.state ||
        !['applied', 'duplicate'].includes(result.outcome)) throw Error('Playback changed')
  }
}

export function progress(client: Client, viewer: string) {
  let version: number | undefined
  let pending = Promise.resolve()
  function validate(data: Snapshot) {
    if (data.outcome !== 'current' || data.viewer_id !== viewer || !data.transport_read_only) throw Error('Unexpected viewer snapshot')
    return data
  }
  async function discover(id: string) {
    // A 404 may describe this item alone. Only cache positive capability.
    const data = await optional(client.read(snapshot, api.snapshot, { id }))
    if (!data && version) throw Error('Missing media')
    if (data) validate(data)
    version = data ? data.version || -1 : 0
    return data
  }
  async function stateFor(id: string) {
    await pending
    const data = await discover(id)
    if (!data) return optional(client.read(state, api.state, { id }))
    if (!data.state) return undefined
    if (data.version !== 1) return data.state
    return { ...data.state, reset: resetAction(client, id, data) }
  }
  async function launch(id: string, active: () => boolean) {
    await pending
    if (!active()) throw Error('Playback cancelled')
    if (!version) await discover(id)
    if (!active()) throw Error('Playback cancelled')
    if (version === 0) return undefined
    if (version !== 1) return { state: await stateFor(id), write: undefined }
    const data = validate(await client.read(snapshot, api.launch, { id }))
    const write = data.version === 1 ? writer(client, id, data, active) : undefined
    return { state: data.state ?? undefined, write }
  }
  function save(id: string, position_seconds: number, duration_seconds: number, write?: (sample: Sample) => Promise<void>) {
    const body = { position_seconds, duration_seconds }
    const result = pending.then(async () => {
      if (write) await write(body)
      else if (version === 0) await client.request(api.progress, { id, body })
      else throw Error('Read-only playback')
    })
    pending = result.catch(() => undefined)
    return result
  }
  // The server checkpoints a participant before acknowledging Leave.
  function leaving(request: Promise<Response>) {
    pending = Promise.all([pending, request.catch(() => undefined)]).then(() => undefined)
  }
  return { saved: () => pending, leaving, state: stateFor, launch, save, sync: () => !!version }
}
