import * as v from 'valibot'
import { endpoints } from './endpoints.ts'
import type { transport } from './transport.ts'

const text = v.nullish(v.string())
const number = v.nullish(v.number())
const schema = v.object({
  hls_audio_selection: v.nullish(v.boolean()),
  source_hdr: v.nullish(v.boolean()),
  audio_tracks: v.array(v.object({ track_index: number, language: text, codec: text, channels: number })),
  subtitle_tracks: v.nullish(v.array(v.object({ language: text, format: text }))),
  summary: v.nullish(v.object({
    container: text, video_codec: text, video_profile: text, video_frame_rate: number,
    resolution_width: number, resolution_height: number, dolby_vision_profile: number,
  })),
})

export type Technical = v.InferOutput<typeof schema>
type Client = ReturnType<typeof transport>
const recent = new WeakMap<Client, { id: string; until: number; request: Promise<Technical> }>()

export function technical(client: Client, id: string) {
  const entry = recent.get(client)
  if (entry?.id === id && Date.now() < entry.until) return entry.request
  const request = client.read(schema, endpoints.technical, { id })
  recent.set(client, { id, request, until: Date.now() + 15000 })
  void request.catch(() => { if (recent.get(client)?.request === request) recent.delete(client) })
  return request
}
