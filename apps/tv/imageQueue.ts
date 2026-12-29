// Leave connections free for page requests and playback on HTTP/1.1 TVs.
export function imageQueue(load: (path: string, signal?: AbortSignal) => Promise<Blob>) {
  const waiting = new Set<() => void>()
  let running = 0
  function advance() {
    const next = waiting.values().next().value
    if (next && running < 4) {
      waiting.delete(next)
      next()
    }
  }
  return (path: string, onCancel: (cancel: () => void) => void) => new Promise<string>((resolve, reject) => {
    const controller = typeof AbortController === 'undefined' ? undefined : new AbortController()
    const start = () => {
      running++
      void load(path, controller?.signal).then(blob => { resolve(URL.createObjectURL(blob)) }).catch(reject)
        .then(() => { running--; advance() })
    }
    waiting.add(start)
    onCancel(() => {
      if (waiting.delete(start)) reject(Error('Image left the screen'))
      else controller?.abort()
    })
    advance()
  })
}
