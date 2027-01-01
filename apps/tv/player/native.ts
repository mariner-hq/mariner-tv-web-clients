import { nativePlan } from '../../../packages/delivery/index.ts'
import { issue, type Grant } from '../api/grants.ts'
import type { Playback } from '../api/playback.ts'
import { probe } from '../api/technical.ts'
import { buffered, type Reader } from './seek.ts'
import { lifetime, type Recovery } from './grant.ts'

async function prepare(api: Playback, video: HTMLVideoElement, id: string, at: number, active: () => boolean) {
  const info = await probe(api.client, id).catch(() => undefined)
  if (!info || !active()) return
  const plan = nativePlan(info, mime => video.canPlayType(mime) === 'probably')
  const duration = info.summary?.duration_seconds
  if (!plan || !duration || duration <= at) return
  const anchor = plan.mode === 'remux' ? at : 0
  const source = await issue(api.client, id, plan, anchor)
  if (source) return { anchor, source, duration }
  return undefined
}

function watch(video: HTMLVideoElement, fallback: () => void, remember: () => void) {
  let timer: number
  const ready = () => { window.clearTimeout(timer) }
  const arm = () => { ready(); timer = window.setTimeout(fallback, 8000) }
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

// A finalized remux becomes byte-seekable after reopening. A growing
// remux needs a new media-time origin, but keeps its grant and launch.
function seeking(video: HTMLVideoElement, source: Grant, load: (anchor: number, time: number) => void,
  failed: (status: number) => void) {
  let generation = 0
  let checking = false
  let ranges = !source.remux
  async function seek(anchor: number, time: number) {
    const current = ++generation
    checking = false
    try {
      if (time >= 0 && (ranges || buffered(video, time))) { video.currentTime = time; return }
      checking = true
      const response = await source.probe(anchor)
      if (generation !== current) return
      if (!response.ok) { failed(response.status); return }
      checking = false
      ranges = time >= 0 && response.headers.get('Accept-Ranges') === 'bytes'
      if (ranges) load(anchor, time)
      else load(anchor + time, 0)
    } catch { if (generation === current) failed(403) }
  }
  return { seek, checking: () => checking, cancel: () => { generation++ } }
}

export function attachNative(api: Playback, video: HTMLVideoElement, id: string, at: number,
  output: Recovery & { started: (reader: Reader) => void }) {
  let target = at
  let anchor = 0
  let pending: ReturnType<typeof seeking> | undefined
  const grant = lifetime(output, () => target)
  const fallback = () => { grant.fallback(anchor) }
  const monitor = watch(video, fallback, () => {
    if (!pending?.checking() && !video.seeking && video.readyState >= 2) target = anchor + video.currentTime
  })
  function seek(time: number) {
    target = anchor + time
    monitor.arm()
    void pending?.seek(anchor, time)
  }
  void prepare(api, video, id, at, grant.active).then(input => {
    if (!input) { fallback(); return }
    const { source, duration } = input
    if (!grant.active()) { void source.revoke(); return }
    grant.begin(source)
    function load(start_seconds: number, time: number) {
      if (!grant.active()) return
      anchor = start_seconds
      output.started({ start_seconds, duration_seconds: duration, fallback, seek })
      video.crossOrigin = 'anonymous'
      video.src = source.url(anchor)
      video.currentTime = time
      monitor.arm()
    }
    pending = seeking(video, source, load, grant.finish)
    load(input.anchor, at - input.anchor)
  }).catch(grant.denied)
  return () => {
    grant.stop()
    monitor.stop()
    if (!pending) return
    pending.cancel()
    video.removeAttribute('src')
    video.removeAttribute('crossorigin')
    video.load()
  }
}
