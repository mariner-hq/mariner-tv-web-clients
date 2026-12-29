import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { clampSeek } from '../../../packages/playback/index.ts'
import type { Playback, Stream } from '../api/playback.ts'
import { useStream, type Selection } from './stream.ts'

export type { Selection }

function buffered(video: HTMLVideoElement, time: number) {
  const ranges = video.buffered
  for (let i = 0; i < ranges.length; i++) {
    if (ranges.start(i) <= time && time < ranges.end(i)) return true
  }
  return false
}

function checkpoints(anchor: number, duration: number, write: (at: number) => Promise<void>, warn: (failed: boolean) => void) {
  let saved = anchor
  let attempted = anchor
  let pending: { at: number } | undefined
  return (position: number, periodic = false) => {
    const at = clampSeek(position, duration)
    if (!duration || at === (pending?.at ?? saved) || (periodic && Math.abs(at - attempted) < 10)) return
    const attempt = { at }
    pending = attempt
    attempted = at
    const settle = (failed: boolean) => {
      if (!failed) saved = at
      if (pending === attempt) pending = undefined
      warn(failed)
    }
    void write(at).then(() => { settle(false) }, () => { settle(true) })
  }
}

function useProgress(api: Playback, id: string, video: HTMLVideoElement | null, source: ReturnType<typeof useStream>) {
  const { stream, fail } = source
  const [finished, finish] = useState<Stream>()
  const [warning, warn] = useState(false)
  const [position, update] = useState(0)
  const played = useRef(false)
  useLayoutEffect(() => {
    if (!video || !stream) return
    const { start_seconds: anchor, duration_seconds: duration } = stream
    const write = source.launch.write.current
    const record = checkpoints(anchor, duration, at => api.save(id, at, duration, write), warn)
    let current = anchor
    let running = false
    update(anchor)
    const playing = () => { running = played.current = true }
    const save = () => { if (running) record(current) }
    const tick = () => {
      if (!running || !video.readyState) return
      current = video.currentTime + anchor
      update(current)
      record(current, true)
    }
    const ended = () => {
      tick()
      // An HLS playlist can end early. Allow only a small timestamp rounding gap.
      if (!running || !duration || duration - current > Math.min(1, duration * 0.02)) {
        fail(true)
        return
      }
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
  const { stream, reload, failed } = source
  const { position, warning, played, ended } = useProgress(api, selection.id, video, source)
  const duration = stream?.duration_seconds ?? 0
  const seek = (seconds: number) => {
    if (!video || !stream || !duration || ended) return
    const target = clampSeek(seconds, duration - 0.1)
    const time = target - stream.start_seconds
    if (buffered(video, time)) video.currentTime = time
    else reload(target)
  }
  const retry = () => { reload(played.current && (stream || failed) ? position : source.request.at) }
  const restart = () => {
    played.current = false
    source.launch.replay()
    reload(0)
  }
  function subtitles(track?: string) {
    if (source.bitmap === track) return
    source.burn(track)
    reload(stream ? position : source.request.at)
  }
  function selectAudio(index?: number) {
    if (source.audio === index) return
    source.select(index)
    reload(stream ? position : source.request.at)
  }
  return { stream, request: source.request, position, duration, warning, failed, ended, seek, retry, restart, quality: source.quality,
    audio: source.audio, selectAudio,
    bitmap: source.bitmap, subtitles }
}
