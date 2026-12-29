import * as v from 'valibot'
import { catalog, entries, pageSize } from './catalog.ts'
import { endpoints as api } from './endpoints.ts'
import type { transport } from './transport.ts'

const named = { id: v.string(), name: v.string() }
const playlist = v.object({ ...named, rules: v.unknown(), sorts: v.exactOptional(v.nullable(v.string())) })
const kind = v.literal('clause')
const number = v.strictObject({ type: v.literal('number'), value: v.number() })
const clause = v.variant('field', [
  v.strictObject({ kind, field: v.literal('watched'), operator: v.literal('eq'),
    value: v.strictObject({ type: v.literal('bool'), value: v.boolean() }) }),
  v.strictObject({ kind, field: v.literal('year'), operator: v.picklist(['gte', 'lte']), value: number }),
  v.strictObject({ kind, field: v.literal('added_within_days'), operator: v.literal('eq'), value: number }),
  v.strictObject({ kind, field: v.literal('title'), operator: v.literal('contains'),
    value: v.strictObject({ type: v.literal('text'), value: v.string() }) }),
  v.strictObject({ kind, field: v.literal('genre'), operator: v.picklist(['in', 'not_in']),
    value: v.strictObject({ type: v.literal('text_list'), value: v.strictTuple([v.string()]) }) }),
])
const group = v.strictObject({
  kind: v.literal('group'), conjunction: v.picklist(['and', 'or']), children: v.array(clause),
})

export type Clause = v.InferOutput<typeof clause>
export type Definition = { name: string; rules: v.InferOutput<typeof group> | null; sorts: string[] }

// PUT replaces the entire tree. Reject unfamiliar shapes instead of stripping fields.
function editable(saved: v.InferOutput<typeof playlist>): Definition | undefined {
  const { name, rules } = saved
  const sorts = saved.sorts?.split(',') ?? []
  if (rules === null) return { name, rules, sorts }
  const tree = v.safeParse(group, rules)
  if (tree.success) return { name, rules: tree.output, sorts }
  const single = v.safeParse(clause, rules)
  if (single.success) {
    return { name, rules: { kind: 'group', conjunction: 'and', children: [single.output] }, sorts }
  }
  return undefined
}

export function playlists(client: ReturnType<typeof transport>) {
  const { read, request } = client
  return {
    list: () => read(v.array(playlist), api.playlists),
    get: async (id: string) => editable(await read(playlist, api.playlist, { id })),
    genres: catalog(client).genres,
    items: (id: string, offset: number) => read(entries, api.playlistItems, {
      id, query: `?offset=${String(offset)}&limit=${String(pageSize)}`,
    }),
    create: (body: Definition) => read(playlist, api.createPlaylist, { body }),
    update: (id: string, body: Definition) => read(playlist, api.updatePlaylist, { id, body }),
    remove: (id: string) => request(api.deletePlaylist, { id }),
  }
}

export type Playlists = ReturnType<typeof playlists>
