import { artworkCache } from '../../packages/artwork/index.ts'
import type { Catalog } from './api/catalog.ts'
import { imageQueue } from './imageQueue.ts'

type Path = string | null | undefined
export interface Art { poster?: Path; backdrop?: Path; seasonId?: string; showId?: string }

// Scope in-flight requests and a small set of parent metadata to one viewer.
function parents(catalog: Catalog) {
  const cache = new Map<string, Promise<Art>>()
  async function lookup(kind: 'season' | 'show', id: string): Promise<Art> {
    if (kind === 'show') {
      const { show } = await catalog.show(id)
      return { poster: show.poster_url, backdrop: show.backdrop_url }
    }
    const { season, show } = await catalog.season(id)
    return { poster: season.poster_url, backdrop: season.backdrop_url, ...(show.id && { showId: show.id }) }
  }
  return (kind: 'season' | 'show', id: string) => {
    const key = `${kind}:${id}`
    const entry = cache.get(key)
    if (entry) return entry
    const oldest = cache.keys().next().value
    if (cache.size >= 32 && oldest) cache.delete(oldest)
    const result = lookup(kind, id).catch(() => {
      if (cache.get(key) === result) cache.delete(key)
      return {}
    })
    cache.set(key, result)
    return result
  }
}

function visibility() {
  const listeners = new Map<Element, (visible: boolean) => void>()
  const observer = typeof IntersectionObserver === 'undefined' ? fallback(listeners) : new IntersectionObserver(entries => {
    for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting || entry.intersectionRatio > 0)
  })
  return (image: HTMLImageElement, show: (visible: boolean) => void) => {
    listeners.set(image, show)
    observer.observe(image)
    return () => { listeners.delete(image); observer.unobserve(image) }
  }
}

// Older engines need capture for scroll events inside horizontal rails.
function fallback(listeners: Map<Element, (visible: boolean) => void>) {
  let frame = 0
  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0
      for (const [image, show] of listeners) {
        const box = image.getBoundingClientRect()
        show(box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth)
      }
    })
  }
  return {
    observe() {
      window.addEventListener('scroll', schedule, true)
      window.addEventListener('resize', schedule)
      schedule()
    },
    unobserve() {
      if (listeners.size) return
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
    },
  }
}

export function artwork(load: Parameters<typeof imageQueue>[0], catalog: Catalog) {
  const queue = imageQueue(load)
  const cache = artworkCache(queue.enqueue, url => { URL.revokeObjectURL(url) })
  const clear = () => { cache.clear(); queue.close() }
  return { ...cache, clear, parent: parents(catalog), observe: visibility() }
}

export function display(cache: ReturnType<typeof artwork>, image: HTMLImageElement, art: Art, wide: boolean) {
  let active = true
  const stopped = () => !active
  let request: ReturnType<typeof cache.acquire> | undefined
  const tried = new Set<string>()
  async function tryImage(path: Path) {
    if (!active || !path || tried.has(path)) return false
    tried.add(path)
    request?.release()
    image.dataset.art = path
    request = cache.acquire(path)
    const url = await request.ready
    if (stopped() || !url) return false
    return new Promise<boolean>(resolve => {
      image.onload = () => {
        image.classList.toggle('vertical', image.naturalHeight > image.naturalWidth)
        resolve(true)
      }
      image.onerror = () => { request?.release(true); resolve(false) }
      image.src = url
    })
  }
  async function resolve(source: Art): Promise<void> {
    if (!active) return
    if (await tryImage(wide ? source.backdrop : source.poster)) return
    if (await tryImage(wide ? source.poster : source.backdrop) || stopped()) return
    if (source.seasonId) return resolve(await cache.parent('season', source.seasonId))
    if (source.showId) return resolve(await cache.parent('show', source.showId))
    image.src = 'logo.svg'
    image.classList.add('missing')
  }
  void resolve(art)
  return () => {
    active = false
    delete image.dataset.art
    image.onload = image.onerror = null
    image.classList.remove('vertical', 'missing')
    image.src = 'logo.svg'
    request?.release()
  }
}
