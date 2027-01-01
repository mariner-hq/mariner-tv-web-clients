import type { Playback, Stream } from '../api/playback.ts'
import { RequestError } from '../api/transport.ts'

export function cancellation() {
  return typeof AbortController === 'undefined' ? undefined : new AbortController()
}

// A playlist read refreshes the server's idle timer without resuming a
// paused transcode. A missed poll alone does not invalidate buffered media.
export function keepAlive(client: Playback['client'], stream: Stream, video: HTMLVideoElement) {
  const controller = cancellation()
  const timer = window.setInterval(() => {
    if (!video.paused || video.ended) return
    void client.asset(stream.session_id, stream.master_playlist_url, controller?.signal)
      .then(response => client.timed(response.text())).catch(() => undefined)
  }, 30000)
  return () => {
    window.clearInterval(timer)
    controller?.abort()
  }
}

// A 404 while the server prepares the playlist does not consume network retries.
function playlistBackoff() {
  let retries = 0
  return (error: unknown) => {
    if (error instanceof RequestError && error.status === 404) return 350
    const gateway = error instanceof RequestError && [502, 503, 504].includes(error.status)
    if ((!gateway && !(error instanceof TypeError)) || retries >= 2) throw error
    return 350 * 2 ** retries++
  }
}

export async function playlist(client: Playback['client'], stream: Stream, active: () => boolean, signal?: AbortSignal) {
  const deadline = Date.now() + 120000
  const backoff = playlistBackoff()
  while (active()) {
    try {
      const response = await client.asset(stream.session_id, stream.master_playlist_url, signal)
      return await client.timed(response.text())
    } catch (error) {
      if (!active()) return undefined
      const delay = backoff(error)
      if (Date.now() + delay >= deadline) throw error
      await new Promise(resolve => window.setTimeout(resolve, delay))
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
