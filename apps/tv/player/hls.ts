import type Hls from 'hls.js'
import { reachedEnd } from '../../../packages/playback/index.ts'
import type { LoaderCallbacks, LoaderConfiguration, LoaderContext, LoaderStats } from 'hls.js'
import type { Playback, SharedMedia, Stream } from '../api/playback.ts'
import { RequestError } from '../api/transport.ts'
import { cancellation, downloads, keepAlive, playlist } from './downloads.ts'
import { seekReader, type Reader } from './seek.ts'

type Host = Window & { Hls?: typeof Hls }

let loading: Promise<void> | undefined
async function library(host: Host) {
  if (!host.Hls) {
    loading ??= new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'hls.js'
      script.onload = () => { resolve() }
      script.onerror = () => { loading = undefined; script.remove(); reject(Error('Player unavailable')) }
      document.head.appendChild(script)
    })
    await loading
  }
  if (!host.Hls?.isSupported()) throw Error('Unsupported media engine')
  return host.Hls
}

function mediaLoader(client: Playback['client'], stream: Stream, manifest: string) {
  const download = downloads(client, stream, manifest)
  return class {
    private controller = cancellation()
    context: LoaderContext | null = null
    stats: LoaderStats = {
      aborted: false, loaded: 0, retry: 0, total: 0, chunkCount: 0, bwEstimate: 0,
      loading: { start: 0, first: 0, end: 0 }, parsing: { start: 0, end: 0 }, buffering: { start: 0, first: 0, end: 0 },
    }
    destroy() { this.abort() }
    abort() {
      // hls.js destroys completed loaders before sampling their bandwidth.
      if (this.stats.loading.end) return
      this.stats.aborted = true
      this.controller?.abort()
    }
    load(context: LoaderContext, _: LoaderConfiguration, callbacks: LoaderCallbacks<LoaderContext>) {
      this.context = context
      const { stats } = this
      stats.loading.start = performance.now()
      void download(context.url, context.responseType === 'arraybuffer', stats.loading, this.controller?.signal).then(data => {
        if (stats.aborted) return
        stats.loading.end = performance.now()
        stats.total = stats.loaded = typeof data === 'string' ? data.length : data.byteLength
        callbacks.onSuccess({ url: context.url, data, code: 200 }, stats, context, null)
      }, (error: unknown) => {
        if (stats.aborted) return
        this.controller?.abort()
        const code = error instanceof RequestError ? error.status : 0
        callbacks.onError({ code, text: 'Stream unavailable' }, context, null, stats)
      })
    }
  }
}

interface QualityEvents {
  preferred: { current: string | undefined }
  update: (quality: Quality) => void
}

export interface Quality {
  levels: { name: string; index: number }[]
  selected: number
  playing: number
  select: (index: number) => void
}

function renditions(engine: Hls, Engine: typeof Hls, { preferred, update }: QualityEvents) {
  function levels() {
    const detected = engine.levels.map(({ height, bitrate, frameRate, videoCodec }, index) => {
      const size = height > 0 ? `${String(height)}p` : ''
      const rate = bitrate > 0 ? `${String(bitrate / 1000)} kb/s` : ''
      const name = [size, rate].filter(Boolean).join(' · ')
      const details = [frameRate > 0 ? `${String(frameRate)} fps` : '', videoCodec].filter(Boolean).join(' · ')
      return { name, index, details }
    }).filter(level => level.name)
    return detected.map(({ name, index, details }) => {
      const duplicate = detected.some(level => level.index !== index && level.name === name)
      return { index, name: duplicate && details ? `${name} · ${details}` : name }
    })
  }
  function report() {
    update({ levels: levels(), selected: engine.manualLevel, playing: engine.currentLevel, select })
  }
  function select(index: number) {
    const level = levels().find(entry => entry.index === index)
    preferred.current = level?.name
    engine.nextLevel = level?.index ?? -1
    report()
  }
  function restore() {
    const level = levels().find(entry => entry.name === preferred.current)
    preferred.current = level?.name
    if (level || !engine.autoLevelEnabled) engine.loadLevel = level?.index ?? -1
    report()
  }
  engine.on(Engine.Events.MANIFEST_PARSED, restore)
  engine.on(Engine.Events.LEVELS_UPDATED, restore)
  engine.on(Engine.Events.LEVEL_SWITCHED, report)
}

function decode(api: SharedMedia, video: HTMLVideoElement, prepare: (active: () => boolean) => Promise<Stream | undefined>,
  started: (stream: Reader & Stream) => void, failed: () => void, quality?: QualityEvents, offset = 0) {
  let active = true
  const controller = cancellation()
  let engine: Hls | undefined
  const current = () => active
  async function source() {
    const stream = await prepare(current)
    if (!stream || !active) return
    const manifest = await playlist(api.client, stream, current, controller?.signal)
    return { stream, manifest }
  }
  async function connect() {
    const [Engine, input] = await Promise.all([library(window), source()])
    if (!current() || !input) return
    const { stream, manifest } = input
    if (!manifest) throw Error('Empty manifest')
    engine = new Engine({
      loader: mediaLoader(api.client, stream, manifest), enableWorker: false, startPosition: offset,
      backBufferLength: 30, maxBufferLength: 24, maxMaxBufferLength: 45, capLevelToPlayerSize: true,
    })
    const reader = seekReader(video, time => {
      const list = engine?.latestLevelDetails
      return !!list && time >= list.fragmentStart && time < list.fragmentEnd
    })
    started({ ...stream, seek: reader.seek })
    if (quality) renditions(engine, Engine, quality)
    engine.on(Engine.Events.DESTROYING, reader.stop)
    engine.on(Engine.Events.ERROR, (_, data) => {
      if (!active) return
      const missing = data.details === Engine.ErrorDetails.FRAG_LOAD_ERROR && [404, 410].includes(data.response?.code ?? 0)
      if ((missing || data.fatal) && reader.recover()) return
      if (data.fatal) failed()
      else if (missing) video.dispatchEvent(new Event('mariner:missing-segment'))
    })
    engine.attachMedia(video)
    engine.loadSource(new URL(stream.master_playlist_url, api.client.base).href)
  }
  void connect().catch(() => { if (active) failed() })
  return () => {
    active = false
    controller?.abort()
    engine?.destroy()
  }
}

// Only the party service owns this session and its watch history.
export function attachParty(api: SharedMedia, video: HTMLVideoElement, stream: Stream, offset: number, failed: () => void) {
  const stop = decode(api, video, () => Promise.resolve(stream), () => undefined, failed, undefined, offset)
  const ended = () => {
    const { start_seconds, duration_seconds } = stream
    if (video.ended && duration_seconds > 0 && !reachedEnd(start_seconds + video.currentTime, duration_seconds)) failed()
  }
  video.addEventListener('ended', ended)
  return () => {
    video.removeEventListener('ended', ended)
    stop()
  }
}

export function attach(api: Playback, video: HTMLVideoElement, id: string, position: Promise<number>,
  options: { bitmap: string | undefined; audio: number | undefined; hdr: boolean },
  started: (stream: Reader) => void, failed: () => void, quality: QualityEvents) {
  const reader = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  let session: Stream | undefined
  function release() {
    if (session) void api.stop(session.session_id, reader).catch(() => undefined)
    session = undefined
  }
  async function prepare(current: () => boolean) {
    const at = await position
    if (!current()) return
    const stream = await api.start(id, at, reader, options.hdr, options.bitmap, options.audio)
    session = stream
    if (!current()) {
      release()
      return
    }
    return stream
  }
  let stopPolling: (() => void) | undefined
  const stop = decode(api, video, prepare, stream => {
    stopPolling = keepAlive(api.client, stream, video)
    started(stream)
  }, failed, quality)
  return () => {
    stopPolling?.()
    stop()
    release()
  }
}
