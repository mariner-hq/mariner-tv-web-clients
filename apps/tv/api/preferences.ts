import * as v from 'valibot'
import * as api from './operations.ts'
import { recent } from './probeCache.ts'
import type { transport } from './transport.ts'

const pair = { key: v.string(), value: v.unknown() }
const snapshot = v.object({ preferences: v.array(v.object({
  ...pair, source: v.optional(v.string()), hidden: v.optional(v.boolean()),
  options: v.optional(v.array(v.string())), min: v.nullish(v.number()), max: v.nullish(v.number()),
})) })
const applied = v.object({ ...pair, source: v.string(), applied: v.boolean() })
export type Preference = v.InferOutput<typeof snapshot>['preferences'][number]
export type FinishTarget = 'stay' | 'home' | 'details'
export type ResumeMode = 'ask' | 'resume' | 'restart'

function finishTarget(value: unknown): FinishTarget {
  return value === 'home' || value === 'details' ? value : 'stay'
}

function resumeMode(value: unknown): ResumeMode {
  return value === 'ask' || value === 'restart' ? value : 'resume'
}

export function preferences(client: ReturnType<typeof transport>) {
  const { read } = client
  let resume = resumeMode(undefined)
  let revision = 0
  async function list() {
    const before = revision
    const rows = (await read(snapshot, api.preferences)).preferences
    if (revision === before) resume = resumeMode(rows.find(row => row.key === 'playback.resume_behaviour')?.value)
    return rows
  }
  async function playback() {
    const data = await list()
    const value = (key: string) => data.find(pref => pref.key === key)?.value
    const wait = value('playback.next_up_wait')
    const enabled = value('playback.autoplay_next') === true
    const delay = enabled && typeof wait === 'number' && Number.isInteger(wait) && wait >= 0 && wait <= 30
      ? wait : undefined
    const volume = value('playback.default_volume')
    const language = value('subtitles.preferred_language')
    return { delay, finish: finishTarget(value('playback.on_finish')),
      volume: typeof volume === 'number' && volume >= 0 && volume <= 100 ? volume / 100 : undefined,
      captions: { mode: value('subtitles.default_mode'), language: typeof language === 'string' ? language : '',
        forced: value('subtitles.prefer_forced') === true } }
  }
  async function save(pref: Preference, value?: string | number | boolean): Promise<Preference> {
    const id = pref.key
    const result = value === undefined
      ? await read(applied, api.resetPreference, { id })
      : await read(applied, api.setPreference, { id, body: { value } })
    if (result.key !== id || !result.applied) throw Error('Preference not applied')
    revision++
    if (id === 'playback.preferred_audio_language') recent.delete(client)
    if (id === 'playback.resume_behaviour') resume = resumeMode(result.value)
    return { ...pref, value: result.value, source: result.source }
  }
  return { list, playback, save, resumeMode: () => resume, revision: () => revision }
}
