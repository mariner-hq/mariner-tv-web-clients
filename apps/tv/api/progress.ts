import * as v from 'valibot'
import * as api from './operations.ts'
import { RequestError, type transport } from './transport.ts'

type Client = ReturnType<typeof transport>
const seconds = v.pipe(v.number(), v.minValue(0))
const state = v.object({ position_seconds: seconds, duration_seconds: seconds, completed: v.boolean() })
const snapshot = v.object({
  viewer_id: v.string(), version: v.number(), outcome: v.string(), state: v.nullable(state),
  revision: v.pipe(v.number(), v.safeInteger(), v.minValue(0)), transport_read_only: v.boolean(),
  launch_id: v.nullish(v.string()),
})
export type Snapshot = v.InferOutput<typeof snapshot>
const batch = v.object({ version: v.literal(1), items: v.array(v.object({
  media_item_id: v.string(), snapshot: v.nullable(snapshot),
})) })
type Sample = Pick<v.InferOutput<typeof state>, 'position_seconds' | 'duration_seconds'>
type Mutation = Sample & {
  mutation_id: string; expected_viewer: string; launch_id: Snapshot['launch_id']; base_revision: number; intent: string
}

function mutationId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = ((bytes[6] ?? 0) & 15) | 64
  bytes[8] = ((bytes[8] ?? 0) & 63) | 128
  return Array.from(bytes, (n, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + (256 + n).toString(16).slice(1)).join('')
}

function transient(error: unknown) {
  return error instanceof RequestError ? error.status >= 500 || [408, 429].includes(error.status)
    : error instanceof TypeError || error instanceof SyntaxError
}

// One viewer session owns these immutable requests. Never retain player callbacks.
function receipts(client: Client) {
  const unresolved = new Map<string, { body: Mutation; retry?: Promise<void> }>()
  async function send(id: string, body: Mutation) {
    const result = await client.read(snapshot, api.sync, { id, body }).catch((error: unknown) => {
      if (transient(error)) {
        unresolved.delete(id)
        unresolved.set(id, { body })
        const oldest = unresolved.keys().next()
        if (unresolved.size > 16 && !oldest.done) unresolved.delete(oldest.value)
      } else if (unresolved.get(id)?.body === body) unresolved.delete(id)
      throw error
    })
    if (unresolved.get(id)?.body === body) unresolved.delete(id)
    return result
  }
  async function retry(id: string, body: Mutation) {
    try {
      const result = await send(id, body)
      // Conflict retires the old writer. Only the new launch supplies the resume point.
      if (!validReceipt(result, body, true)) throw Error('Playback changed')
    } catch (error) {
      if (!(error instanceof RequestError && error.status === 422)) throw error
    }
  }
  function reconcile(id: string) {
    const entry = unresolved.get(id)
    if (!entry) return undefined
    entry.retry ??= retry(id, entry.body)
    return entry.retry
  }
  return { send, reconcile, mutationId, validReceipt }
}

function validReceipt(result: Snapshot, body: Mutation, retired = false) {
  return result.version === 1 && result.viewer_id === body.expected_viewer && result.transport_read_only &&
    (['applied', 'duplicate', 'below_floor'].includes(result.outcome) || (retired && result.outcome === 'conflict'))
}

export type Writer = (store: ReturnType<typeof receipts>, id: string, initial: Snapshot,
  active: () => boolean) => (sample: Sample) => Promise<void>

async function optional<T>(operation: Promise<T>) {
  try { return await operation }
  catch (error) {
    if (error instanceof RequestError && error.status === 404) return undefined
    throw error
  }
}

interface History {
  state: Snapshot['state'] | undefined
  change?: (watched: boolean) => () => Promise<History>
}

function history(client: Client, id: string, data: Snapshot): History {
  const { viewer_id: expected_viewer, revision: base_revision } = data
  if (data.version !== 1) return { state: data.state }
  function change(watched: boolean) {
    const body = { intent: watched ? 'watched' : 'reset', expected_viewer, base_revision, mutation_id: mutationId() }
    return async () => {
      const result = await client.read(snapshot, api.sync, { id, body })
      if (result.version !== 1 || result.viewer_id !== expected_viewer || !result.transport_read_only ||
          !['applied', 'duplicate'].includes(result.outcome) || (watched ? !result.state?.completed : result.state !== null)) {
        throw Error('Playback changed')
      }
      return history(client, id, result)
    }
  }
  return { state: data.state, change }
}

function validate(data: Snapshot, viewer: string) {
  if (data.outcome !== 'current' || data.viewer_id !== viewer || !data.transport_read_only) throw Error('Unexpected viewer snapshot')
  return data
}

async function snapshots(client: Client, viewer: string, ids: string[]) {
  const item_ids = Array.from(new Set(ids))
  if (!item_ids.length || item_ids.length > 50) return
  const { items } = await client.read(batch, api.snapshots, { body: { item_ids } })
  if (items.length !== item_ids.length) throw Error('Incomplete history')
  const result = new Map<string, Snapshot['state']>()
  items.forEach(({ media_item_id: id, snapshot: data }, index) => {
    if (item_ids[index] !== id) throw Error('Unexpected episode')
    if (!data) return
    if (data.version !== 1) throw Error('Unexpected history version')
    result.set(id, validate(data, viewer).state)
  })
  return result
}

export function progress(client: Client, viewer: string) {
  const store = receipts(client)
  let version: number | undefined
  let pending = Promise.resolve()
  async function discover(id: string) {
    // A 404 may describe this item alone. Only cache positive capability.
    const data = await optional(client.read(snapshot, api.snapshot, { id }))
    if (!data && version) throw Error('Missing media')
    if (data) validate(data, viewer)
    version = data ? data.version || -1 : 0
    return data
  }
  async function inspect(id: string): Promise<History> {
    await pending
    const data = await discover(id)
    if (!data) return { state: await optional(client.read(state, api.state, { id })) }
    return history(client, id, data)
  }
  const stateFor = async (id: string) => (await inspect(id)).state ?? undefined
  async function launch(id: string, active: () => boolean, writer: Writer) {
    await pending
    if (!active()) throw Error('Playback cancelled')
    if (!version) await discover(id)
    if (!active()) throw Error('Playback cancelled')
    if (version === 0) return undefined
    if (version !== 1) return { state: await stateFor(id), write: undefined }
    await store.reconcile(id)
    if (!active()) throw Error('Playback cancelled')
    const data = validate(await client.read(snapshot, api.launch, { id }), viewer)
    const write = data.version === 1 ? writer(store, id, data, active) : undefined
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
  const historyFor = async (ids: string[]) => version === 1 ? snapshots(client, viewer, ids) : undefined
  return { saved: () => pending, leaving, inspect, historyFor, state: stateFor, launch, save, sync: () => !!version }
}
