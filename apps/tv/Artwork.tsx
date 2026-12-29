import { createContext, type ComponentChildren } from 'preact'
import { useContext, useLayoutEffect, useMemo, useRef } from 'preact/hooks'
import { artworkCache } from '../../packages/artwork/index.ts'

const Cache = createContext<ReturnType<typeof artworkCache> | undefined>(undefined)
const placeholder = 'logo.svg'

interface ProviderProps {
  load: (path: string) => Promise<Blob>
  children: ComponentChildren
}

export function ArtworkProvider({ load, children }: ProviderProps) {
  const cache = useMemo(() => artworkCache(
    async path => URL.createObjectURL(await load(path)),
    url => { URL.revokeObjectURL(url) },
  ), [load])
  useLayoutEffect(() => cache.clear, [cache])
  return <Cache.Provider value={cache}>{children}</Cache.Provider>
}

function observe(image: HTMLImageElement, show: (visible: boolean) => void) {
  if (typeof IntersectionObserver === 'undefined') {
    show(true)
    return
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) show(entry.isIntersecting || entry.intersectionRatio > 0)
  })
  observer.observe(image)
  return observer
}

export function Artwork(props: { path: string | null | undefined; class: string }) {
  const cache = useContext(Cache)
  const ref = useRef<HTMLImageElement>(null)
  const { path } = props
  useLayoutEffect(() => {
    const image = ref.current
    if (!cache || !image || !path) return
    let current: ReturnType<typeof cache.acquire> | undefined
    let stopped = false
    const hide = () => {
      if (!current) return
      image.src = placeholder
      current.release()
      current = undefined
    }
    const observer = observe(image, visible => {
      if (stopped || visible === !!current) return
      if (!visible) {
        hide()
        return
      }
      const request = cache.acquire(path)
      current = request
      void request.ready.then(url => {
        if (current === request && url) image.src = url
      })
    })
    return () => {
      stopped = true
      observer?.disconnect()
      hide()
    }
  }, [cache, path])
  return <img ref={ref} class={props.class} alt="" src={placeholder} onError={({ currentTarget }) => {
    if (currentTarget.getAttribute('src') !== placeholder) currentTarget.src = placeholder
  }} />
}
