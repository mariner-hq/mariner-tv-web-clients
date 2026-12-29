import { useLayoutEffect, useMemo, useState } from 'preact/hooks'
import type { Room, Timeline } from '../api/party.ts'
import type { Playback } from '../api/playback.ts'
import { attachParty } from '../player/hls.ts'

export function useStream({ media, timeline, room, offline }: {
  media: Playback; timeline: Timeline; room: Room; offline: boolean
}) {
  const [video, bind] = useState<HTMLVideoElement | null>(null)
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const session = timeline.session
  const anchor = session?.session_start_seconds ?? 0
  const received = useMemo(() => performance.now(), [timeline])
  const position = () => timeline.position_seconds + (timeline.playing ? (performance.now() - received) / 1000 : 0)
  useLayoutEffect(() => {
    if (!session || !video) return
    fail(false)
    return attachParty(media, video, {
      session_id: session.session_id, start_seconds: anchor, duration_seconds: room.duration_seconds,
      master_playlist_url: `/api/v1/hls/${session.session_id}/master.m3u8`,
    }, Math.max(0, position() - anchor), () => { fail(true) })
  }, [media, video, session?.session_id, anchor, attempt])
  useLayoutEffect(() => {
    if (!video) return
    let active = true
    const sync = (tolerance: number) => {
      if (document.hidden || offline || failed) {
        video.pause()
        return
      }
      if (!video.readyState) return
      const target = Math.max(0, Math.min(video.duration, position() - anchor))
      if (Math.abs(video.currentTime - target) > tolerance) video.currentTime = target
      if (!timeline.playing) video.pause()
      else if (video.paused && !video.ended) void video.play().catch(() => { if (active) fail(true) })
    }
    // Apply small remote seeks promptly; avoid chasing ordinary decoder jitter on every tick.
    sync(timeline.playing ? .5 : .05)
    const resume = () => { sync(timeline.playing ? 2.5 : .05) }
    // A long stretch of uninterrupted playback may have no transport events.
    const timer = timeline.playing && !offline && !failed ? window.setInterval(() => {
      if (!video.seeking && video.readyState >= video.HAVE_FUTURE_DATA) resume()
    }, 1000) : undefined
    video.addEventListener('canplay', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      active = false
      window.clearInterval(timer)
      video.removeEventListener('canplay', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [video, timeline, failed, offline])
  return { video, anchor, bind, failed, position, retry: () => { retry(attempt + 1) } }
}
