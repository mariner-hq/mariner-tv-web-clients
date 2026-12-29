import { createContext, type ComponentChildren } from 'preact'
import { useContext, useLayoutEffect, useMemo, useRef } from 'preact/hooks'
import type { Catalog } from './api/catalog.ts'
import { artwork, display, type Art } from './images.ts'

const Cache = createContext<ReturnType<typeof artwork> | undefined>(undefined)

interface ProviderProps {
  load: (path: string, signal?: AbortSignal) => Promise<Blob>
  catalog: Catalog
  children: ComponentChildren
}

export function ArtworkProvider({ load, catalog, children }: ProviderProps) {
  const cache = useMemo(() => artwork(load, catalog), [load, catalog])
  useLayoutEffect(() => cache.clear, [cache])
  return <Cache.Provider value={cache}>{children}</Cache.Provider>
}

export function Artwork(props: { art: Art; wide?: boolean; class: string }) {
  const cache = useContext(Cache)
  const ref = useRef<HTMLImageElement>(null)
  const { art, wide } = props
  useLayoutEffect(() => {
    const image = ref.current
    if (!cache || !image) return
    if (!(art.poster || art.backdrop || art.seasonId || art.showId)) {
      image.classList.add('missing')
      return () => { image.classList.remove('missing') }
    }
    let release: (() => void) | undefined
    const stop = cache.observe(image, visible => {
      if (visible && !release) release = display(cache, image, art, !!wide)
      if (!visible && release) {
        release()
        release = undefined
      }
    })
    return () => { stop(); release?.() }
  }, [cache, art.poster, art.backdrop, art.seasonId, art.showId, wide])
  return <img ref={ref} class={props.class} alt="" decoding="async" src="logo.svg" />
}
