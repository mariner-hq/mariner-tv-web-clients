import type { Stream } from '../api/playback.ts'

export type Reader = Pick<Stream, 'start_seconds' | 'duration_seconds' | 'delivered_mode'> & {
  seek: (time: number, replace: () => void) => void
  fallback?: () => void
}

export function buffered(video: HTMLVideoElement, time: number) {
  const ranges = video.buffered
  for (let i = 0; i < ranges.length; i++) {
    if (ranges.start(i) <= time && time < ranges.end(i)) return true
  }
  return false
}

// The playlist often outlives the TV's SourceBuffer. A server disk budget
// can still remove a listed segment, so keep the target until seeked.
export function seekReader(video: HTMLVideoElement, generated: (time: number) => boolean) {
  let fallback: (() => void) | undefined
  function clear() { fallback = undefined }
  video.addEventListener('seeked', clear)
  function seek(time: number, replace: () => void) {
    clear()
    if (!buffered(video, time)) {
      if (!video.readyState || !generated(time) || time >= video.duration) {
        replace()
        return
      }
      fallback = replace
    }
    video.currentTime = time
  }
  function recover() {
    if (!fallback) return false
    const replace = fallback
    clear()
    replace()
    return true
  }
  function stop() {
    clear()
    video.removeEventListener('seeked', clear)
  }
  return { seek, recover, stop }
}
