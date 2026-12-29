import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { clampSeek, resumePoint } from '../../../packages/playback/index.ts'
import type { Playback, Stream } from '../api/playback.ts'
import { attach, type Quality } from './hls.ts'

export interface Selection { id: string; title: string; restart: boolean; resume?: number }

function useLaunch(api: Playback, selection: Selection) {
  const launch = useRef<ReturnType<Playback['launch']>>()
  const write = useRef<Parameters<Playback['save']>[3]>()
  async function position(at?: number) {
    launch.current ??= api.launch(selection.id).catch((error: unknown) => {
      launch.current = undefined
      throw error
    })
    const result = await launch.current
    write.current = result?.write
    if (at !== undefined) return at
    if (selection.restart) return 0
    if (result) return resumePoint(result.state)
    return selection.resume ?? resumePoint(await api.state(selection.id))
  }
  return { position, write, replay: () => { launch.current = undefined } }
}

function buffered(video: HTMLVideoElement, time: number) {
  const ranges = video.buffered
  for (let i = 0; i < ranges.length; i++) {
    if (ranges.start(i) <= time && time < ranges.end(i)) return true
  }
  return false
}

function useStream(api: Playback, selection: Selection, video: HTMLVideoElement | null) {
  const [request, start] = useState<{ at?: number }>({})
  const [stream, setStream] = useState<Stream>()
  const [failed, fail] = useState(false)
  const [quality, update] = useState<Quality>()
  const [bitmap, burn] = useState<string>()
  const [audio, select] = useState<number>()
  const launch = useLaunch(api, selection)
  const preferred = useRef<string | undefined>(undefined)
  useLayoutEffect(() => {
    if (!video || failed) return
    const stop = attach(api, video, selection.id, launch.position(request.at), bitmap, audio, setStream,
      () => { fail(true) }, { preferred, update })
    return () => {
      stop()
      update(undefined)
      setStream(undefined)
    }
  }, [api, selection, video, request, failed, bitmap, audio])
  function reload(at?: number) {
    fail(false)
    start(at === undefined ? {} : { at })
  }
  return { stream, failed, reload, fail, requested: request.at, quality, bitmap, burn, launch, audio, select }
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
    let last = anchor
    let current = anchor
    let running = false
    update(anchor)
    const playing = () => { running = played.current = true }
    const save = () => {
      if (!running || !duration) return
      const now = clampSeek(current, duration)
      if (now === last) return
      last = now
      void api.save(id, now, duration, write).then(() => { warn(false) }, () => { warn(true) })
    }
    const tick = () => {
      if (!running || !video.readyState) return
      current = video.currentTime + anchor
      update(current)
      if (Math.abs(current - last) >= 10) save()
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
  const retry = () => { reload(played.current ? position : source.requested) }
  const restart = () => {
    played.current = false
    source.launch.replay()
    reload(0)
  }
  function subtitles(track?: string) {
    if (source.bitmap === track) return
    source.burn(track)
    reload(stream ? position : source.requested)
  }
  function selectAudio(index?: number) {
    if (source.audio === index) return
    source.select(index)
    reload(stream ? position : source.requested)
  }
  return { stream, position, duration, warning, failed, ended, seek, retry, restart, quality: source.quality,
    audio: source.audio, selectAudio,
    bitmap: source.bitmap, subtitles }
}
