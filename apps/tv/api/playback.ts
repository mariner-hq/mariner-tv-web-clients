import * as v from 'valibot'
import { endpoints as api } from './endpoints.ts'
import { preferences } from './preferences.ts'
import { RequestError, type transport } from './transport.ts'

const seconds = v.pipe(v.number(), v.minValue(0))
const state = v.object({ position_seconds: seconds, duration_seconds: seconds, completed: v.boolean() })
const stream = v.object({
  session_id: v.pipe(v.string(), v.regex(/^[\w-]+$/)), master_playlist_url: v.string(),
  start_seconds: seconds, duration_seconds: seconds,
})
const markers = v.object({ markers: v.array(v.object({
  kind: v.string(), start_seconds: seconds, end_seconds: v.nullish(seconds),
})) })
const next = v.object({ id: v.string(), title: v.nullish(v.string()) })

export function playback(client: ReturnType<typeof transport>) {
  const { read, request } = client
  let pending = Promise.resolve()
  return {
    client,
    saved: () => pending,
    async state(id: string) {
      await pending
      try {
        return await read(state, api.state, { id })
      } catch (error) {
        if (error instanceof RequestError && error.status === 404) return undefined
        throw error
      }
    },
    save(id: string, position_seconds: number, duration_seconds: number) {
      const body = { position_seconds, duration_seconds }
      const result = pending.then(() => request(api.progress, { id, body }))
      pending = result.then(() => undefined, () => undefined)
      return result
    },
    start(id: string, position: number, reader: string) {
      const query = `?client_session_id=${reader}&start_seconds=${String(position)}`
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
