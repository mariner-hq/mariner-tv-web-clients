import * as v from 'valibot'
import { endpoints as api } from './endpoints.ts'
import type { transport } from './transport.ts'

const pair = { key: v.string(), value: v.unknown() }
const snapshot = v.object({ preferences: v.array(v.object({
  ...pair, source: v.optional(v.string()), hidden: v.optional(v.boolean()),
  options: v.optional(v.array(v.string())), min: v.nullish(v.number()), max: v.nullish(v.number()),
})) })
const applied = v.object({ ...pair, source: v.string(), applied: v.boolean() })
export type Preference = v.InferOutput<typeof snapshot>['preferences'][number]
export type FinishTarget = 'stay' | 'home' | 'details'

function finishTarget(value: unknown): FinishTarget {
  return value === 'home' || value === 'details' ? value : 'stay'
}

export function preferences({ read }: ReturnType<typeof transport>) {
  async function list() {
    return (await read(snapshot, api.preferences)).preferences
  }
  async function playback() {
    const data = await list()
    const value = (key: string) => data.find(pref => pref.key === key)?.value
    const wait = value('playback.next_up_wait')
    const enabled = value('playback.autoplay_next') === true
    const delay = enabled && typeof wait === 'number' && Number.isInteger(wait) && wait >= 0 && wait <= 30
      ? wait : undefined
    return { delay, finish: finishTarget(value('playback.on_finish')) }
  }
  async function save(pref: Preference, value?: string | number | boolean): Promise<Preference> {
    const id = pref.key
    const result = value === undefined
      ? await read(applied, api.resetPreference, { id })
      : await read(applied, api.setPreference, { id, body: { value } })
    if (result.key !== id || !result.applied) throw Error('Preference not applied')
    return { ...pref, value: result.value, source: result.source }
  }
  return { list, playback, save }
}
