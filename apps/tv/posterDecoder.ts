import { thumbnail } from './thumbnail.ts'

declare const POSTER_WORKER: string

// Packaged file: pages cannot reliably launch a sibling worker by URL.
function create() {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return
  const url = URL.createObjectURL(new Blob([POSTER_WORKER], { type: 'text/javascript' }))
  try { return new Worker(url) }
  catch { return undefined }
  finally { URL.revokeObjectURL(url) }
}

export function posterDecoder() {
  let worker: Worker | undefined
  let disabled = false
  let pending = Promise.resolve()
  let abort: (() => void) | undefined
  function close() {
    disabled = true
    worker?.terminate()
    worker = undefined
    abort?.()
  }
  function run(agent: Worker, blob: Blob, width: number) {
    return new Promise<Blob | null>(resolve => {
      const timer = window.setTimeout(close, 6000)
      const finish = (result: Blob | null) => {
        window.clearTimeout(timer)
        abort = undefined
        agent.onmessage = agent.onerror = null
        resolve(result)
      }
      abort = () => { finish(null) }
      agent.onmessage = (event: MessageEvent<Blob | null>) => { finish(event.data) }
      agent.onerror = event => { event.preventDefault(); close() }
      try { agent.postMessage({ blob, width }) } catch { close() }
    })
  }
  function decode(blob: Blob, path: string, cancelled: () => boolean) {
    const result = pending.then(async () => {
      if (cancelled() || !/^image\/(jpeg|webp|png)$/.test(blob.type)) return blob
      const width = path.endsWith('/backdrop') ? 1280 : path.endsWith('/still') ? 640 : 320
      if (!disabled) worker ??= create()
      const art = worker && await run(worker, blob, width)
      return art ?? thumbnail(blob, width, cancelled)
    }).catch(() => blob)
    pending = result.then(() => undefined)
    return result
  }
  return { decode, close }
}
