import { useLayoutEffect, useRef } from 'preact/hooks'
import type { useStream } from './stream.ts'

type Source = ReturnType<typeof useStream>
interface PlaybackState { source: Source; ended: boolean; fallback: number | undefined }

export function hold(video: HTMLVideoElement | null) {
  if (!video) return
  // pause() alone cannot cancel autoplay before the reader attaches its source.
  video.autoplay = false
  video.pause()
}

function monitor(video: HTMLVideoElement, current: { current: PlaybackState }) {
  let asleep = false, armed = false
  let decoded = false
  let lost = false
  let at: number | undefined
  function remember() {
    const { source, fallback } = current.current
    if (source.stream && video.readyState) at = source.stream.start_seconds + video.currentTime
    else at = fallback
  }
  function suspend() {
    hold(video)
    if (asleep) return
    asleep = true
    const { source, ended } = current.current
    armed = !source.failed && !ended
    decoded = !!video.readyState
    remember()
  }
  function recover() {
    const { source, ended } = current.current
    if (!armed || ended || source.denied) return
    lost = true
    if (asleep || document.hidden) return
    armed = false
    if (source.stream?.fallback) source.stream.fallback()
    else source.reload(at, !video.autoplay)
  }
  function wake() {
    if (document.hidden || !asleep) return
    asleep = false
    if (lost || current.current.source.failed || video.error || (decoded && !video.readyState)) recover()
  }
  const visibility = () => { if (document.hidden) suspend(); else wake() }
  // The LG screensaver can take focus without hiding the document. System
  // overlays also blur the window, so leave a running movie alone.
  const blur = () => { if (video.paused && !video.autoplay) suspend() }
  const playing = () => { if (document.hidden) hold(video); else asleep = false }
  const tick = () => { if (armed && !asleep && video.readyState) remember() }
  // HLS can retry an expired segment until the entire wake buffer runs dry.
  const missing = () => { tick(); recover() }
  const events: [EventTarget, string, () => void][] = [
    [document, 'visibilitychange', visibility], [window, 'pagehide', suspend], [window, 'pageshow', wake],
    [window, 'blur', blur], [window, 'focus', wake],
    [video, 'playing', playing], [video, 'timeupdate', tick], [video, 'error', recover],
    [video, 'mariner:missing-segment', missing],
  ]
  for (const [target, event, fn] of events) target.addEventListener(event, fn)
  if (document.hidden) suspend()
  return { recover, armed: () => armed, stop() {
    for (const [target, event, fn] of events) target.removeEventListener(event, fn)
  } }
}

export function useWake(video: HTMLVideoElement | null, source: Source, ended: boolean, fallback?: number) {
  const current = useRef({ source, ended, fallback })
  current.current = { source, ended, fallback }
  const reader = useRef<ReturnType<typeof monitor>>()
  useLayoutEffect(() => {
    if (!video) return
    video.autoplay = !source.request.paused && !document.hidden
    reader.current = monitor(video, current)
    return () => { reader.current?.stop(); reader.current = undefined }
  }, [video, source.request])
  // An expired reader may only fail when Play requests the next segment.
  useLayoutEffect(() => { if (source.failed) reader.current?.recover() }, [source.failed])
  return source.failed && !source.denied && !ended && !!reader.current?.armed()
}
