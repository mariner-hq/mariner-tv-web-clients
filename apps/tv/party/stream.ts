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
    const sync = () => {
      if (document.hidden || offline || failed) {
        video.pause()
        return
      }
      if (!video.readyState) return
      const target = Math.max(0, Math.min(video.duration, position() - anchor))
      if (Math.abs(video.currentTime - target) > (timeline.playing ? 2.5 : 0.05)) video.currentTime = target
      if (!timeline.playing) video.pause()
      else if (video.paused && !video.ended) void video.play().catch(() => { if (active) fail(true) })
    }
    sync()
    // A long stretch of uninterrupted playback may have no transport events.
    const timer = timeline.playing && !offline && !failed ? window.setInterval(() => {
      if (!video.seeking && video.readyState >= video.HAVE_FUTURE_DATA) sync()
    }, 1000) : undefined
    video.addEventListener('canplay', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      active = false
      window.clearInterval(timer)
      video.removeEventListener('canplay', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [video, timeline, failed, offline])
  return { video, anchor, bind, failed, position, retry: () => { retry(attempt + 1) } }
}
