import type Hls from 'hls.js'
import type { LoaderCallbacks, LoaderConfiguration, LoaderContext, LoaderStats } from 'hls.js'
import type { Playback, Stream } from '../api/playback.ts'
import { RequestError } from '../api/transport.ts'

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
  let initial = true
  const master = new URL(stream.master_playlist_url, client.base).href
  return class {
    context: LoaderContext | null = null
    stats: LoaderStats = {
      aborted: false, loaded: 0, retry: 0, total: 0, chunkCount: 0, bwEstimate: 0,
      loading: { start: 0, first: 0, end: 0 }, parsing: { start: 0, end: 0 }, buffering: { start: 0, first: 0, end: 0 },
    }
    destroy() { this.abort() }
    abort() { this.stats.aborted = true }
    load(context: LoaderContext, _: LoaderConfiguration, callbacks: LoaderCallbacks<LoaderContext>) {
      this.context = context
      const { stats } = this
      stats.loading.start = performance.now()
      void this.download(context).then(data => {
        if (stats.aborted) return
        stats.loading.end = performance.now()
        stats.total = stats.loaded = typeof data === 'string' ? data.length : data.byteLength
        callbacks.onSuccess({ url: context.url, data, code: 200 }, stats, context, null)
      }, (error: unknown) => {
        if (stats.aborted) return
        const code = error instanceof RequestError ? error.status : 0
        callbacks.onError({ code, text: 'Stream unavailable' }, context, null, stats)
      })
    }
    async download(context: LoaderContext) {
      if (initial && context.url === master) {
        initial = false
        this.stats.loading.first = performance.now()
        return manifest
      }
      const response = await client.asset(stream.session_id, context.url)
      this.stats.loading.first = performance.now()
      return context.responseType === 'arraybuffer' ? client.timed(response.arrayBuffer()) : client.timed(response.text())
    }
  }
}

async function ready(api: Playback, stream: Stream, active: () => boolean) {
  const deadline = Date.now() + 120000
  while (active()) {
    try {
      const response = await api.client.asset(stream.session_id, stream.master_playlist_url)
      return await api.client.timed(response.text())
    } catch (error) {
      if (!(error instanceof RequestError) || error.status !== 404 || Date.now() >= deadline) throw error
      await new Promise(resolve => window.setTimeout(resolve, 350))
    }
  }
  return undefined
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

function decode(api: Playback, video: HTMLVideoElement, prepare: (active: () => boolean) => Promise<Stream | undefined>,
  started: (stream: Stream) => void, failed: () => void, quality?: QualityEvents, offset = 0) {
  let active = true
  let engine: Hls | undefined
  const current = () => active
  async function source() {
    const stream = await prepare(current)
    if (!stream || !active) return
    const manifest = await ready(api, stream, current)
    return { stream, manifest }
  }
  async function connect() {
    const [Engine, input] = await Promise.all([library(window), source()])
    if (!current() || !input) return
    const { stream, manifest } = input
    if (!manifest) throw Error('Empty manifest')
    started(stream)
    engine = new Engine({
      loader: mediaLoader(api.client, stream, manifest), enableWorker: false, startPosition: offset,
      backBufferLength: 30, maxBufferLength: 24, maxMaxBufferLength: 45, capLevelToPlayerSize: true,
    })
    if (quality) renditions(engine, Engine, quality)
    engine.on(Engine.Events.ERROR, (_, data) => { if (active && data.fatal) failed() })
    engine.attachMedia(video)
    engine.loadSource(new URL(stream.master_playlist_url, api.client.base).href)
  }
  void connect().catch(() => { if (active) failed() })
  return () => {
    active = false
    engine?.destroy()
  }
}

// Only the party service owns this session and its watch history.
export function attachParty(api: Playback, video: HTMLVideoElement, stream: Stream, offset: number, failed: () => void) {
  return decode(api, video, () => Promise.resolve(stream), () => undefined, failed, undefined, offset)
}

export function attach(api: Playback, video: HTMLVideoElement, id: string, position: Promise<number>,
  bitmap: string | undefined, audio: number | undefined,
  started: (stream: Stream) => void, failed: () => void, quality: QualityEvents) {
  const reader = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  let session: Stream | undefined
  function release() {
    if (session) void api.stop(session.session_id, reader).catch(() => undefined)
    session = undefined
  }
  async function prepare(current: () => boolean) {
    const at = await position
    if (!current()) return
    const stream = await api.start(id, at, reader, bitmap, audio)
    session = stream
    if (!current()) {
      release()
      return
    }
    return stream
  }
  const stop = decode(api, video, prepare, started, failed, quality)
  return () => {
    stop()
    release()
  }
}
