import type Hls from 'hls.js'
import type { LoaderCallbacks, LoaderConfiguration, LoaderContext, LoaderStats } from 'hls.js'
import type { Playback, Stream } from '../api/playback.ts'
import { RequestError } from '../api/transport.ts'

type Host = Window & { Hls?: typeof Hls }

async function library(host: Host) {
  if (!host.Hls) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'hls.js'
      script.onload = () => { resolve() }
      script.onerror = () => { reject(Error('Player unavailable')) }
      document.head.appendChild(script)
    })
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

export function attach(api: Playback, video: HTMLVideoElement, id: string, position: number,
  started: (stream: Stream) => void, failed: () => void) {
  const reader = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  let active = true
  const current = () => active
  let engine: Hls | undefined
  let session: Stream | undefined
  function release() {
    if (session) void api.stop(session.session_id, reader).catch(() => undefined)
    session = undefined
  }
  async function connect() {
    const Engine = await library(window)
    if (!active) return
    const stream = await api.start(id, position, reader)
    session = stream
    if (!current()) {
      release()
      return
    }
    const manifest = await ready(api, stream, current)
    if (!current()) return
    if (!manifest) throw Error('Empty manifest')
    started(stream)
    engine = new Engine({
      loader: mediaLoader(api.client, stream, manifest), enableWorker: false, startPosition: 0,
      backBufferLength: 30, maxBufferLength: 24, maxMaxBufferLength: 45, capLevelToPlayerSize: true,
    })
    engine.on(Engine.Events.ERROR, (_, data) => { if (active && data.fatal) failed() })
    engine.attachMedia(video)
    engine.loadSource(new URL(stream.master_playlist_url, api.client.base).href)
  }
  void connect().catch(() => { if (active) failed() })
  return () => {
    active = false
    engine?.destroy()
    release()
  }
}
