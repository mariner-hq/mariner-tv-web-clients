import { posterDecoder } from './posterDecoder.ts'

// Leave connections free for page requests and playback on HTTP/1.1 TVs.
export function imageQueue(load: (path: string, signal?: AbortSignal) => Promise<Blob>) {
  const decoder = posterDecoder()
  const waiting = new Map<string, () => void>()
  let running = 0
  function advance() {
    if (!waiting.size || running >= 2) return
    const focused = document.activeElement?.querySelector('img')?.dataset.art
    const path = focused && waiting.has(focused) ? focused : waiting.keys().next().value
    if (!path) return
    const next = waiting.get(path)
    waiting.delete(path)
    next?.()
  }
  const enqueue = (path: string, onCancel: (cancel: () => void) => void) => new Promise<string>((resolve, reject) => {
    let controller: AbortController | undefined
    let cancelled = false
    const start = () => {
      if (typeof AbortController !== 'undefined') controller = new AbortController()
      running++
      void load(path, controller?.signal).then(async blob => {
        const art = await decoder.decode(blob, path, () => cancelled)
        if (!cancelled) resolve(URL.createObjectURL(art))
      }).catch(() => { controller?.abort(); reject(Error('Artwork unavailable')) })
        .then(() => { running--; advance() })
    }
    waiting.set(path, start)
    onCancel(() => {
      cancelled = true
      waiting.delete(path)
      controller?.abort()
      reject(Error('Image left the screen'))
    })
    advance()
  })
  return { enqueue, close: decoder.close }
}
