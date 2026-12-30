import type { transport } from '../api/transport.ts'
import type { View } from './cards.ts'
import type { Route } from './pages.ts'

// Metadata only. Each client owns its cache; artwork has a separate memory budget.
export function recentPages(client: ReturnType<typeof transport>) {
  const pages = new Map<string, { view: View; until: number }>()
  const pending = new Map<string, Promise<View>>()
  function key(route: Route) {
    return JSON.stringify([client.revision(), document.documentElement.lang, route])
  }
  function get(route: Route) {
    const id = key(route)
    const entry = pages.get(id)
    if (!entry) return
    pages.delete(id)
    if (entry.until <= Date.now()) return
    pages.set(id, entry)
    return entry.view
  }
  function remember(id: string, view: View) {
    if (view.warning) return
    pages.delete(id)
    pages.set(id, { view, until: Date.now() + 20000 })
    if (pages.size > 12) {
      const oldest = pages.keys().next()
      if (!oldest.done) pages.delete(oldest.value)
    }
  }
  function load(route: Route, fetchPage: () => Promise<View>) {
    const id = key(route)
    const reading = pending.get(id)
    if (reading) return reading
    const request = fetchPage()
    pending.set(id, request)
    void request.then(view => {
      if (pending.get(id) !== request) return
      pending.delete(id)
      if (route.offset && view.total !== undefined && route.offset >= view.total) return
      remember(id, view)
    }, () => { if (pending.get(id) === request) pending.delete(id) })
    return request
  }
  function invalidate() {
    pending.clear()
    pages.clear()
  }
  return { get, load, invalidate }
}
