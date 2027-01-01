import * as v from 'valibot'
import { endpoints as api } from './endpoints.ts'
import type { preferences } from './preferences.ts'
import type { transport } from './transport.ts'
import type { progress } from './progress.ts'
import { progressWriter } from './progressWriter.ts'

export interface SharedMedia {
  client: ReturnType<typeof transport>
  preferences: ReturnType<typeof preferences>
}
// Only an authenticated playback adapter may supply a native source. No
// production provider until the server offers scoped playback credentials.
export interface NativeSource {
  url: string
  renewAfter: number
  renew: () => Promise<number>
  revoke: () => Promise<void>
  failure: () => Promise<'delivery' | 'expired' | 'denied'>
  finalized?: () => Promise<string | undefined>
}
export type SoloMedia = SharedMedia & ReturnType<typeof progress> & {
  native?: (id: string, plan: { mode: 'direct' | 'remux'; video: string; audio: string }, anchor: number) =>
    Promise<NativeSource | undefined>
}

const seconds = v.pipe(v.number(), v.minValue(0))
const stream = v.object({
  session_id: v.pipe(v.string(), v.regex(/^[\w-]+$/)), master_playlist_url: v.string(),
  start_seconds: seconds, duration_seconds: seconds,
  delivered_mode: v.nullish(v.string()),
})
const markers = v.object({ analysis_status: v.optional(v.string()), markers: v.array(v.object({
  kind: v.string(), title: v.nullish(v.string()), start_seconds: seconds, end_seconds: v.nullish(seconds),
})) })
const next = v.object({ id: v.string(), title: v.nullish(v.string()) })

export function playback(media: SoloMedia) {
  const { client } = media
  const { read, request } = client
  return {
    ...media,
    launch: (id: string, active: () => boolean) => media.launch(id, active, progressWriter),
    start(id: string, position: number, reader: string, hdr: boolean, bitmap?: string, audio?: number) {
      const subtitle = bitmap ? `&subtitle_track_id=${encodeURIComponent(bitmap)}` : ''
      const sync = media.sync() ? '&playback_sync=true' : ''
      const sound = audio === undefined ? '' : `&audio_track_index=${String(audio)}`
      const range = hdr ? '&hdr=true' : ''
      const query = `?client_session_id=${reader}&start_seconds=${String(position)}${subtitle}${sync}${sound}${range}`
      return read(stream, api.start, { id, query })
    },
    stop: (id: string, reader: string) => request(api.stop, { id, query: `?client_session_id=${reader}` }),
    markers: (id: string) => read(markers, api.markers, { id }),
    async next(id: string) {
      const response = await request(api.next, { id })
      if (response.status === 204) return undefined
      return v.parse(next, await client.timed(response.json()))
    },
  }
}

export type Playback = ReturnType<typeof playback>
export type Stream = v.InferOutput<typeof stream>
