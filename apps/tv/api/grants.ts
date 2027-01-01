import * as v from 'valibot'
import * as endpoints from './operations.ts'
import { MissingEndpoint, RequestError } from './transport.ts'
import type { Playback } from './playback.ts'

const timing = { renew_after_seconds: v.number(), expires_in_seconds: v.number() }
const issued = v.object({ ...timing, grant_id: v.string(), playback_url: v.string() })
type Client = Playback['client']
type Profile = { mode: string; container: string; video: string; audio: string; audio_index?: number }

export async function issue(client: Client, id: string, profile: Profile, start_seconds: number) {
  const { mode, container, video, audio } = profile
  const body = { mode, container, video_codec: video, audio_codec: audio, audio_index: profile.audio_index, start_seconds }
  const data = await client.read(issued, endpoints.issueGrant, { id, body }).catch((error: unknown) => {
    if (error instanceof MissingEndpoint || (error instanceof RequestError && [405, 422, 503].includes(error.status))) return
    throw error
  })
  if (!data) return
  const management = { id: data.grant_id }
  const revoke = () => client.request(endpoints.revokeGrant, management).catch(() => undefined)
  const prefix = `/api/v1/items/${encodeURIComponent(id)}/playback-stream?grant=`
  const [, secret, anchor] = /^([\w-]+)&start_seconds=([\d.]+)$/.exec(data.playback_url.slice(prefix.length)) ?? []
  if (!data.playback_url.startsWith(prefix) || !secret || Number(anchor) !== start_seconds) {
    void revoke()
    throw new RequestError(400)
  }
  const url = (at: number) => `${client.base}${prefix}${secret}&start_seconds=${String(at)}`
  const probe = (at: number) => client.timed(client.mediaHead(url(at)))
  const renew = () => client.read(v.object(timing), endpoints.renewGrant, management)
  return { url, probe, renew, revoke, timing: data, remux: mode === 'remux' }
}

export type Grant = NonNullable<Awaited<ReturnType<typeof issue>>>
