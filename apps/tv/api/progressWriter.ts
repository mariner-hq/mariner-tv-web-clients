import { RequestError } from './transport.ts'
import type { Writer } from './progress.ts'

function interrupted(error: unknown) {
  return error instanceof TypeError || (error instanceof RequestError && [502, 503, 504].includes(error.status))
}

// Only the deferred solo player creates a writer. The viewer keeps receipts
// across launches, while each writer owns exactly one launch and revision.
export const progressWriter: Writer = (store, id, initial, active) => {
  const { viewer_id: expected_viewer, launch_id } = initial
  let latest = initial
  let lost = false
  let replay = !!initial.state?.completed
  type Mutation = Parameters<typeof store.send>[1]
  let pending: Mutation | undefined
  async function send(body: Mutation) {
    pending = body
    const result = await store.send(id, body).catch((error: unknown) => {
      if (error instanceof RequestError && [401, 403, 404, 409].includes(error.status)) lost = true
      if (error instanceof RequestError && error.status === 422) pending = undefined
      throw error
    })
    if (!store.validReceipt(result, body)) {
      lost = true
      throw Error('Playback changed')
    }
    pending = undefined
    latest = result
    if (result.outcome !== 'below_floor') replay = false
  }
  return async sample => {
    if (lost || !launch_id) throw Error('Playback superseded')
    // Resolve the previous receipt before assigning a revision to a newer sample.
    const previous = pending
    if (previous) {
      await send(previous)
      if (previous.position_seconds === sample.position_seconds && previous.duration_seconds === sample.duration_seconds) return
    }
    const body = { ...sample, mutation_id: store.mutationId(), expected_viewer, launch_id, base_revision: latest.revision,
      intent: replay ? 'replay' : 'progress' }
    try { await send(body) }
    catch (error) {
      if (active() || !interrupted(error)) throw error
      await send(body)
    }
  }
}
