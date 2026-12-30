import { useLayoutEffect, useState } from 'preact/hooks'
import type { Route } from './pages.ts'
import type { Viewer } from './viewer.ts'

// webOS and Tizen may deliver both lifecycle signals for one return.
export function useHomeWake(route: Route, viewer: Viewer, refresh: () => void) {
  const [wake, update] = useState(0)
  useLayoutEffect(() => {
    if (route.destination.kind !== 'home') return
    let away = document.hidden
    function suspend() { away = true }
    function resume() {
      if (document.hidden) suspend()
      else if (away) {
        away = false
        viewer.pages.invalidate()
        update(value => value + 1)
        refresh()
      }
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pagehide', suspend)
    window.addEventListener('pageshow', resume)
    return () => {
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pagehide', suspend)
      window.removeEventListener('pageshow', resume)
    }
  }, [route, viewer])
  return wake
}
