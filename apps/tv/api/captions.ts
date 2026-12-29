import * as v from 'valibot'
import { endpoints } from './endpoints.ts'
import type { transport } from './transport.ts'

const label = v.exactOptional(v.nullable(v.string()))
const schema = v.array(v.object({
  id: v.string(), servable: v.boolean(), language: label, title: label, format: v.string(),
  forced: v.exactOptional(v.boolean()), hearing_impaired: v.exactOptional(v.boolean()),
  burnable: v.exactOptional(v.boolean()), is_default: v.exactOptional(v.boolean()),
}))

type Client = ReturnType<typeof transport>

export async function captionTracks(client: Client, id: string) {
  const tracks = await client.read(schema, endpoints.tracks, { id })
  return tracks.filter(track => track.servable || track.burnable)
}

export async function primaryAudio(client: Client, id: string) {
  const info = v.object({ audio_tracks: v.array(v.object({ language: label })) })
  return (await client.read(info, endpoints.technical, { id })).audio_tracks[0]?.language
}

export async function captionBlob(client: Client, id: string, trackId: string) {
  const response = await client.request(endpoints.track, { id, child: trackId })
  const blob = await client.timed(response.blob())
  if (blob.type.split(';')[0] !== 'text/vtt') throw Error('Expected WebVTT')
  return blob
}
