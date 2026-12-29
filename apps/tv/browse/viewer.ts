import { catalog } from '../api/catalog.ts'
import { collections } from '../api/collections.ts'
import { discovery } from '../api/discovery.ts'
import { playback } from '../api/playback.ts'
import { playlists } from '../api/playlists.ts'
import { identity } from '../api/session.ts'
import type { transport } from '../api/transport.ts'
import type { View } from './cards.ts'
import type { Route } from './pages.ts'

// Only restore a page from the same history entry, language and viewer.
function recentPages(client: ReturnType<typeof transport>) {
  const pages = new WeakMap<Route, { view: View; until: number; revision: number; language: string }>()
  return {
    get(route: Route) {
      const page = pages.get(route)
      if (page && page.until > Date.now() && page.revision === client.revision() &&
        page.language === document.documentElement.lang) return page.view
      return undefined
    },
    remember(route: Route, view: View, revision: number) {
      if (['library', 'search', 'people', 'person', 'genres', 'genre', 'libraries'].includes(route.destination.kind)) {
        pages.set(route, { view, until: Date.now() + 20000, revision, language: document.documentElement.lang })
      }
    },
  }
}

export function viewer(client: ReturnType<typeof transport>, viewerId: string) {
  return {
    pages: recentPages(client),
    identity: identity(client, viewerId),
    catalog: catalog(client), groups: collections(client), lists: playlists(client),
    discovery: discovery(client), media: playback(client, viewerId), image: client.image,
  }
}

export type Viewer = ReturnType<typeof viewer>
