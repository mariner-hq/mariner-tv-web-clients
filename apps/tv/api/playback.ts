import * as v from 'valibot'
import { endpoints as api } from './endpoints.ts'
import { preferences } from './preferences.ts'
import type { transport } from './transport.ts'
import { progress } from './progress.ts'

const seconds = v.pipe(v.number(), v.minValue(0))
const stream = v.object({
  session_id: v.pipe(v.string(), v.regex(/^[\w-]+$/)), master_playlist_url: v.string(),
  start_seconds: seconds, duration_seconds: seconds,
})
const markers = v.object({ analysis_status: v.optional(v.string()), markers: v.array(v.object({
  kind: v.string(), title: v.nullish(v.string()), start_seconds: seconds, end_seconds: v.nullish(seconds),
})) })
const next = v.object({ id: v.string(), title: v.nullish(v.string()) })

export function playback(client: ReturnType<typeof transport>, viewer: string) {
  const { read, request } = client
  const history = progress(client, viewer)
  return {
    client,
    ...history,
    start(id: string, position: number, reader: string, bitmap?: string, audio?: number) {
      const subtitle = bitmap ? `&subtitle_track_id=${encodeURIComponent(bitmap)}` : ''
      const sync = history.sync() ? '&playback_sync=true' : ''
      const sound = audio === undefined ? '' : `&audio_track_index=${String(audio)}`
      const query = `?client_session_id=${reader}&start_seconds=${String(position)}${subtitle}${sync}${sound}`
      return read(stream, api.start, { id, query })
    },
    stop: (id: string, reader: string) => request(api.stop, { id, query: `?client_session_id=${reader}` }),
    markers: (id: string) => read(markers, api.markers, { id }),
    preferences: preferences(client),
    async next(id: string) {
      const response = await request(api.next, { id })
      if (response.status === 204) return undefined
      return v.parse(next, await client.timed(response.json()))
    },
  }
}

export type Playback = ReturnType<typeof playback>
export type Stream = v.InferOutput<typeof stream>
