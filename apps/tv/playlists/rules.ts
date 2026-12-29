import type { Clause, Definition } from '../api/playlistRules.ts'

export type Rule = { key: number; field: Clause['field']; value: string; alternate: boolean }
export const sorts = ['title_asc', 'added_desc', 'year_desc', 'rating_desc'] as const
const fields = ['watched', 'year', 'genre', 'title', 'added_within_days'] as const

export function next<T>(values: readonly T[], current: T) {
  return values[values.indexOf(current) + 1] ?? values[0]
}

export function newRule(key: number, previous?: Rule): Rule {
  const field = previous && next(fields, previous.field)
  return { key, field: field ?? 'watched', value: '', alternate: false }
}

export function initialRules({ rules }: Definition): Rule[] {
  return rules?.children.map(({ field, operator, value }, key) => ({
    key, field, alternate: operator === 'lte' || operator === 'not_in' || value.value === true,
    value: String(value.value),
  })) ?? []
}

function positiveInteger(value: string) {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0
}

function encode({ field, alternate, value }: Rule): Clause | undefined {
  const kind = 'clause'
  if (field === 'watched') return { kind, field, operator: 'eq', value: { type: 'bool', value: alternate } }
  if (!value.trim()) return
  if (field === 'title') return { kind, field, operator: 'contains', value: { type: 'text', value } }
  if (field === 'genre') {
    return { kind, field, operator: alternate ? 'not_in' : 'in', value: { type: 'text_list', value: [value] } }
  }
  if (!positiveInteger(value)) return
  const numeric = { type: 'number', value: Number(value) } as const
  if (field === 'year') return { kind, field, operator: alternate ? 'lte' : 'gte', value: numeric }
  return { kind, field, operator: 'eq', value: numeric }
}

export type Incomplete = { row: number | 'name' }

export function definition(name: string, conjunction: 'and' | 'or', rules: Rule[], order: string[]): Definition | Incomplete {
  if (!name.trim()) return { row: 'name' }
  const children: Clause[] = []
  for (const rule of rules) {
    const clause = encode(rule)
    if (!clause) return { row: rule.key }
    children.push(clause)
  }
  return { name: name.trim(), sorts: order, rules: children.length ? { kind: 'group', conjunction, children } : null }
}
