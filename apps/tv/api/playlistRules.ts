import * as v from 'valibot'
import type { SavedList } from './playlists.ts'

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
export function editable({ name, rules, sorts: order }: SavedList): Definition | undefined {
  const sorts = order?.split(',') ?? []
  if (rules === null) return { name, rules, sorts }
  const tree = v.safeParse(group, rules)
  if (tree.success) return { name, rules: tree.output, sorts }
  const single = v.safeParse(clause, rules)
  if (single.success) {
    return { name, rules: { kind: 'group', conjunction: 'and', children: [single.output] }, sorts }
  }
  return undefined
}
