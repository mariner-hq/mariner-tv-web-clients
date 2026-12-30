import { useLayoutEffect, useMemo, useState } from 'preact/hooks'
import { roomClock } from '../../../packages/party/index.ts'
import type { Room, Timeline } from '../api/party.ts'
import type { SharedMedia } from '../api/playback.ts'
import { attachParty, useDelayedRetry } from '../player/shared.ts'

function useBuffering(video: HTMLVideoElement | null) {
  const [waiting, wait] = useState(true)
  useLayoutEffect(() => {
    if (!video) return
    // Clock corrections can emit waiting and canplay in the same frame.
    // Keep hidden controls hidden during these brief local seeks.
    let timer: number | undefined
    const stalled = () => {
      timer ??= window.setTimeout(() => { wait(true) }, 300)
    }
    const ready = () => {
      window.clearTimeout(timer)
      timer = undefined
      wait(false)
    }
    video.addEventListener('waiting', stalled)
    video.addEventListener('canplay', ready)
    return () => {
      window.clearTimeout(timer)
      video.removeEventListener('waiting', stalled)
      video.removeEventListener('canplay', ready)
    }
  }, [video])
  return { waiting, wait }
}

export function useStream({ media, timeline, room, offline }: {
  media: SharedMedia; timeline: Timeline; room: Room; offline: boolean
}) {
  const [video, bind] = useState<HTMLVideoElement | null>(null)
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const { waiting, wait } = useBuffering(video)
  const session = timeline.session
  const anchor = session?.session_start_seconds ?? 0
  const buffering = waiting && !offline && !failed
  const delayed = useDelayedRetry(buffering, `${session?.session_id ?? ''}:${String(anchor)}:${String(attempt)}`)
  const { position, correction } = useMemo(() => roomClock(timeline, anchor, () => performance.now()), [timeline, anchor])
  useLayoutEffect(() => {
    // The join response and the pre-suspend timeline may refer to a retired session.
    if (!session || !video || offline) return
    fail(false)
    wait(true)
    return attachParty(media, video, {
      session_id: session.session_id, start_seconds: anchor, duration_seconds: room.duration_seconds,
      master_playlist_url: `/api/v1/hls/${session.session_id}/master.m3u8`,
    }, Math.max(0, position() - anchor), () => { fail(true) })
  }, [media, video, session?.session_id, anchor, attempt, offline, room.duration_seconds])
  useLayoutEffect(() => {
    if (!video) return
    let active = true
    const sync = (event: boolean) => {
      if (document.hidden || offline || failed) {
        video.pause()
        return
      }
      if (!video.readyState) return
      const target = correction(video.currentTime, video.duration, event)
      if (target !== undefined) video.currentTime = target
      if (!timeline.playing) video.pause()
      else if (video.paused && !video.ended) void video.play().catch(() => { if (active) fail(true) })
    }
    sync(true)
    const resume = () => { sync(false) }
    // A long stretch of uninterrupted playback may have no transport events.
    const timer = timeline.playing && !offline && !failed ? window.setInterval(() => {
      if (!video.seeking && video.readyState >= video.HAVE_FUTURE_DATA) resume()
    }, 1000) : undefined
    video.addEventListener('canplay', resume)
    return () => {
      active = false
      window.clearInterval(timer)
      video.removeEventListener('canplay', resume)
    }
  }, [video, timeline, failed, offline])
  return { video, anchor, bind, failed, position, buffering, canRetry: !offline && (failed || delayed),
    retry: () => { retry(attempt + 1) } }
}
