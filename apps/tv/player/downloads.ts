import type { Playback, Stream } from '../api/playback.ts'
import { RequestError } from '../api/transport.ts'

export function cancellation() {
  return typeof AbortController === 'undefined' ? undefined : new AbortController()
}

export async function playlist(client: Playback['client'], stream: Stream, active: () => boolean, signal?: AbortSignal) {
  const deadline = Date.now() + 120000
  while (active()) {
    try {
      const response = await client.asset(stream.session_id, stream.master_playlist_url, signal)
      return await client.timed(response.text())
    } catch (error) {
      if (!(error instanceof RequestError) || error.status !== 404 || Date.now() >= deadline) throw error
      await new Promise(resolve => window.setTimeout(resolve, 350))
    }
  }
  return undefined
}

export function downloads(client: Playback['client'], stream: Stream, manifest: string) {
  let initial = true
  const master = new URL(stream.master_playlist_url, client.base).href
  return async (url: string, binary: boolean, loading: { first: number }, signal?: AbortSignal) => {
    if (initial && url === master) {
      initial = false
      loading.first = performance.now()
      return manifest
    }
    const response = await client.asset(stream.session_id, url, signal)
    loading.first = performance.now()
    return binary ? client.timed(response.arrayBuffer()) : client.timed(response.text())
  }
}
