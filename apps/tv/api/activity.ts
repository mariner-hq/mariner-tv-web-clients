import * as v from 'valibot'
import * as endpoints from './operations.ts'
import type { transport } from './transport.ts'

const viewer = v.object({ id: v.string(), profile: v.object({ id: v.string() }) })
const feed = v.object({
  total: v.number(),
  items: v.array(v.object({
    id: v.string(), created_at: v.number(), event_name: v.string(),
    event_data: v.nullish(v.object({ user_id: v.nullish(v.string()), item_id: v.nullish(v.string()) })),
  })),
})

export async function activity(client: ReturnType<typeof transport>, profile: string, page: number) {
  const user = await client.read(viewer, endpoints.viewer)
  if (!user.id || user.profile.id !== profile) throw Error('Profile changed')
  const size = 5
  const query = `?page=${String(page)}&per_page=${String(size)}`
  const { items, total } = await client.read(feed, endpoints.activity, { query })
  // Elevated accounts receive a mixed feed. Only project this viewer's streams.
  const entries = []
  for (const { id, created_at, event_name, event_data } of items) {
    if (event_name === 'stream.started' && event_data?.user_id === user.id && event_data.item_id) {
      entries.push({ id, time: created_at, item: event_data.item_id })
    }
  }
  return { entries, page, more: (page + 1) * size < total }
}
