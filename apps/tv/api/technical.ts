import * as v from 'valibot'
import * as endpoints from './operations.ts'
import { recent } from './probeCache.ts'
import type { transport } from './transport.ts'

const text = v.nullish(v.string())
const number = v.nullish(v.number())
const schema = v.object({
  probe_state: text,
  hls_audio_selection: v.nullish(v.boolean()),
  source_hdr: v.nullish(v.boolean()),
  high_bit_depth: v.nullish(v.boolean()),
  hdr_output_available: v.nullish(v.boolean()),
  hdr_output_codec: text,
  preferred_audio_index: number,
  audio_tracks: v.array(v.object({ track_index: number, language: text, codec: text, channels: number, title: text,
    is_default: v.optional(v.boolean()), commentary: v.optional(v.boolean()), visual_impaired: v.optional(v.boolean()) })),
  subtitle_tracks: v.nullish(v.array(v.object({
    language: text, title: text, format: text, forced: v.optional(v.boolean()), hearing_impaired: v.optional(v.boolean()),
  }))),
  summary: v.nullish(v.object({
    duration_seconds: number, video_pix_fmt: text,
    container: text, video_codec: text, video_profile: text, video_frame_rate: number,
    resolution_width: number, resolution_height: number, dolby_vision_profile: number,
  })),
})

export type Technical = v.InferOutput<typeof schema>
type Client = ReturnType<typeof transport>

export function probe(client: Client, id: string) {
  const entry = recent.get(client)
  if (entry?.id === id && Date.now() < entry.until) return entry.request
  const request = client.read(schema, endpoints.technical, { id })
  const next = { id, request, until: Infinity }
  recent.set(client, next)
  void request.then(info => {
    next.until = Date.now() + (info.probe_state === 'pending' ? 750 : 15000)
  }, () => { if (recent.get(client) === next) recent.delete(client) })
  return request
}

// The first read may queue a probe. Share each read across audio and captions,
// and stop scheduling retries as soon as the requesting screen closes.
export function technical(client: Client, id: string, receive: (info?: Technical, refreshed?: boolean) => void) {
  let active = true
  let timer: number | undefined
  let delay = 1000
  function load() {
    void probe(client, id).then(info => {
      if (!active) return
      if (info.probe_state === 'pending' && delay <= 4000) {
        timer = window.setTimeout(load, delay)
        delay *= 2
      } else receive(info, delay > 1000)
    }, () => { if (active) receive() })
  }
  load()
  return () => { active = false; window.clearTimeout(timer) }
}
