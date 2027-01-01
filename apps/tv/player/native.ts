import { nativePlan } from '../../../packages/delivery/index.ts'
import type { NativeSource, Playback } from '../api/playback.ts'
import { probe } from '../api/technical.ts'
import { buffered, type Reader } from './seek.ts'

function address(base: string, path: string) {
  const url = new URL(path, base)
  if (url.protocol !== 'https:' || url.origin !== base || url.username || url.password) throw Error('Invalid media origin')
  return url.href
}

interface Output {
  started: (reader: Reader) => void
  replace: (target: number) => void
}

// A growing remux serves a sequential response. Check for a finalized
// Range source only on the first seek beyond the locally playable window.
function seeking(video: HTMLVideoElement, source: NativeSource, load: (url: string, time: number) => void) {
  let generation = 0
  let checking = false
  let check = source.finalized
  async function seek(time: number, replace: () => void) {
    const current = ++generation
    checking = false
    try {
      if (time < 0) { replace(); return }
      if (!check || buffered(video, time)) {
        video.currentTime = time
        return
      }
      checking = true
      const url = await check()
      if (generation !== current) return
      checking = false
      if (!url) { replace(); return }
      check = undefined
      load(url, time)
    } catch { if (generation === current) replace() }
  }
  return { seek, checking: () => checking, cancel: () => { generation++ } }
}

async function prepare(api: Playback, video: HTMLVideoElement, id: string, at: number, active: () => boolean) {
  const info = await probe(api.client, id)
  if (!active()) return
  const plan = nativePlan(info, mime => video.canPlayType(mime) === 'probably')
  const duration = info.summary?.duration_seconds
  if (!plan || !duration || duration <= at || !api.native) return
  const anchor = plan.mode === 'remux' ? at : 0
  const source = await api.native(id, plan, anchor)
  return { anchor, source, duration }
}

function watch(video: HTMLVideoElement, fallback: () => void, remember: () => void) {
  let timer: number
  const arm = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(fallback, 8000)
  }
  const ready = () => { window.clearTimeout(timer) }
  const events: [string, () => void][] = [
    ['error', fallback], ['waiting', arm], ['playing', ready], ['canplay', ready], ['seeked', ready], ['timeupdate', remember],
  ]
  for (const [name, fn] of events) video.addEventListener(name, fn)
  arm()
  return { arm, stop() {
    ready()
    for (const [name, fn] of events) video.removeEventListener(name, fn)
  } }
}

export function attachNative(api: Playback, video: HTMLVideoElement, id: string, at: number, output: Output) {
  let active = true
  let target = at
  let anchor = 0
  let attached = false
  let pending: ReturnType<typeof seeking> | undefined
  function fallback() {
    if (!active) return
    active = false
    output.replace(target)
  }
  const monitor = watch(video, fallback, () => {
    if (!pending?.checking() && !video.seeking && video.readyState >= 2) target = anchor + video.currentTime
  })
  function load(url: string, time: number) {
    const src = address(api.client.base, url)
    attached = true
    video.crossOrigin = 'anonymous'
    video.src = src
    video.currentTime = time
    monitor.arm()
  }
  void prepare(api, video, id, at, () => active).then(input => {
    if (!active) return
    if (!input) { fallback(); return }
    const { source, duration } = input
    anchor = input.anchor
    pending = seeking(video, source, load)
    output.started({ start_seconds: anchor, duration_seconds: duration, fallback,
      seek(time, replace) {
        target = anchor + time
        monitor.arm()
        void pending?.seek(time, replace)
      } })
    load(source.url, at - anchor)
  }).catch(fallback)
  return () => {
    active = false
    pending?.cancel()
    monitor.stop()
    if (!attached) return
    video.removeAttribute('src')
    video.removeAttribute('crossorigin')
    video.load()
  }
}
