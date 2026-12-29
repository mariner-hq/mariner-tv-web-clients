import { useLayoutEffect, useRef } from 'preact/hooks'
import { pageSize } from '../api/catalog.ts'
import type { View } from './cards.ts'
import { loadPage, type Route } from './pages.ts'
import type { Viewer } from './viewer.ts'

// Only warm the next library page when a viewer pauses on the last row.
// The same promise serves an immediate Page Down or Next page.
export function useNextPage(route: Route, view: View | undefined, viewer: Viewer) {
  const timer = useRef<number>()
  useLayoutEffect(() => () => { window.clearTimeout(timer.current) }, [view, route])
  return (target: EventTarget | null) => {
    window.clearTimeout(timer.current)
    if (route.destination.kind !== 'library' || !view?.total) return
    const offset = route.offset + pageSize
    if (offset >= view.total || !(target instanceof HTMLElement)) return
    if (!nearEnd(target, view)) return
    timer.current = window.setTimeout(() => {
      if (target !== document.activeElement || document.hidden) return
      const next = { ...route, offset }
      if (!viewer.pages.get(next)) void viewer.pages.load(next, () => loadPage(viewer, next)).catch(() => undefined)
    }, 240)
  }
}

function nearEnd(target: HTMLElement, view: View) {
  if (target.dataset.key === 'next') return true
  const row = target.parentElement?.dataset.row
  return view.rows.length > 1 && row === view.rows[view.rows.length - 1]?.id
}
