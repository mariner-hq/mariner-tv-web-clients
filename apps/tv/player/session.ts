import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { clampSeek, reachedEnd } from '../../../packages/playback/index.ts'
import { checkpoints } from '../../../packages/progress/index.ts'
import type { Playback } from '../api/playback.ts'
import type { Reader } from './seek.ts'
import { useStream, type Selection } from './stream.ts'
import { useWake } from './wake.ts'

export type { Selection }

function useProgress(api: Playback, id: string, video: HTMLVideoElement | null, source: ReturnType<typeof useStream>) {
  const { stream, fail } = source
  const [finished, finish] = useState<Reader>()
  const [warning, warn] = useState(false)
  const [position, update] = useState(0)
  const played = useRef(false)
  useLayoutEffect(() => { played.current = false }, [source.request])
  useLayoutEffect(() => {
    if (!video || !stream) return
    const { start_seconds: anchor, duration_seconds: duration } = stream
    const write = source.launch.write.current
    const record = checkpoints(anchor, duration, at => api.save(id, at, duration, write), warn)
    let current = anchor
    let running = false
    let completed = false
    update(anchor)
    const playing = () => { running = played.current = true }
    const save = () => { if (running) record(current) }
    const tick = () => {
      if (!video.readyState || completed) return
      current = video.currentTime + anchor
      // The final timeupdate and pause can both precede ended.
      if (video.ended && reachedEnd(current, duration)) current = duration
      update(current)
      if (running) record(current, true)
    }
    const ended = () => {
      tick()
      if (!running || !reachedEnd(current, duration)) {
        if (stream.fallback) stream.fallback()
        else fail(true)
        return
      }
      completed = true
      current = duration
      update(duration)
      save()
      finish(stream)
    }
    const events: [string, () => void][] = [['playing', playing], ['timeupdate', tick], ['pause', save], ['ended', ended]]
    for (const [type, fn] of events) video.addEventListener(type, fn)
    window.addEventListener('pagehide', save)
    return () => {
      save()
      for (const [type, fn] of events) video.removeEventListener(type, fn)
      window.removeEventListener('pagehide', save)
    }
  }, [api, id, video, stream, fail])
  return { position, warning, played, ended: !!stream && finished === stream }
}

export function useSession(api: Playback, selection: Selection, video: HTMLVideoElement | null) {
  const source = useStream(api, selection, video)
  const { stream, reload, request } = source
  const { position, warning, played, ended } = useProgress(api, selection.id, video, source)
  const recovering = useWake(video, source, ended, played.current ? position : request.at)
  const failed = source.failed && !recovering
  const duration = stream?.duration_seconds ?? 0
  const seek = (seconds: number) => {
    if (!video || !stream || !duration || ended) return
    const target = clampSeek(seconds, duration - 0.1)
    const time = target - stream.start_seconds
    stream.seek(time, () => { reload(target, video.paused && !video.autoplay) })
  }
  // Until this reader plays, the last decoded position may belong to a previous seek.
  // Remote Pause and suspension can revoke autoplay after the request begins.
  const retry = () => { reload(played.current ? position : request.at, video ? !video.autoplay : request.paused) }
  function changeTrack(native = false) {
    if (video?.readyState && stream) reload(position, video.paused, native)
    else retry()
  }
  const restart = () => {
    source.launch.replay()
    reload(0)
  }
  function subtitles(track?: string) {
    if (source.bitmap === track) return
    source.burn(track)
    changeTrack()
  }
  function selectAudio(index?: number) {
    if (source.audio === index) return
    source.change(index)
    changeTrack(true)
  }
  function toggleHdr() {
    source.setHdr(!source.hdr)
    changeTrack()
  }
  return { stream, request, position, duration, warning, failed, ended, seek, retry, restart, quality: source.quality,
    confirmed: source.confirmed, reverted: source.reverted,
    recovering, hdr: source.hdr, toggleHdr,
    audio: source.audio, selectAudio, anchor: stream?.start_seconds ?? 0,
    bitmap: source.bitmap, subtitles }
}
