import type { Filters } from '../api/discovery.ts'
import { strings as s } from '../strings.ts'
import { entryCard, itemCard, type Card, type Target, type View } from './cards.ts'
import { details, grid, personCard } from './details.ts'
import { homeView } from './home.ts'
import type { Viewer } from './viewer.ts'

export const tabs = ['home', 'libraries', 'search', 'collections', 'favorites'] as const
export type Tab = typeof tabs[number]
export type Destination = Target | { kind: Tab }
export interface Route {
  destination: Destination
  offset: number
  term: string
  filters?: Filters
  sort?: string
}

async function saved({ groups, lists }: Viewer): Promise<View> {
  const [collections, playlists] = await Promise.all([
    groups.list().catch(() => undefined), lists.list().catch(() => undefined),
  ])
  if (!collections && !playlists) throw Error('Lists unavailable')
  const manual: Card[] = (collections ?? []).map(group => ({
    kind: 'collection', id: group.id, title: group.name, caption: String(group.item_count),
  }))
  const automatic: Card[] = (playlists ?? []).map(list => ({
    kind: 'playlist', id: list.id, title: list.name, caption: s.playlist,
  }))
  const rows = [
    { id: 'collections', title: s.collections, cards: manual },
    { id: 'playlists', title: s.playlists, cards: automatic },
  ].filter(row => row.cards.length)
  return { rows, warning: !collections ? s.groupsFailed : !playlists ? s.listsFailed : '' }
}

async function search({ discovery }: Viewer, { term, offset, filters }: Route): Promise<View> {
  const page = await discovery.search(term, offset, filters)
  const rows = grid(page.items.map(entryCard))
  if (page.people.length && !offset) rows.unshift({ id: 'people', title: s.people, cards: page.people.map(personCard) })
  return { rows, total: page.total, suggestion: page.suggestion }
}

async function browse(viewer: Viewer, target: Target, { offset, filters }: Route): Promise<View> {
  const { kind, id } = target
  const { catalog, discovery, lists } = viewer
  if (kind === 'item' || kind === 'show' || kind === 'season') return details(catalog, target, offset)
  if (kind === 'people') {
    const page = await catalog.people(offset)
    return { rows: grid(page.people.map(personCard)), total: page.total }
  }
  if (kind === 'genres') {
    const groups = await catalog.genres()
    return { rows: grid(groups.map(group => ({ kind: 'genre', id: group.id, title: group.name,
      poster: group.image_url, caption: String(group.item_count) }))) }
  }
  const page = kind === 'playlist' ? await lists.items(id, offset)
    : kind === 'library' ? await discovery.library(id, offset, filters)
      : await catalog.list(kind, id, offset)
  return { total: page.total, rows: grid(page.items.map(entryCard)) }
}

export async function loadPage(viewer: Viewer, route: Route): Promise<View> {
  const { destination, offset, sort } = route
  if ('id' in destination) return browse(viewer, destination, route)
  const { catalog } = viewer
  switch (destination.kind) {
    case 'home':
      await viewer.media.saved()
      return homeView(await catalog.home())
    case 'search': return search(viewer, route)
    case 'favorites': {
      const page = await catalog.favorites(offset, sort)
      return { total: page.total, rows: grid(page.items.map(itemCard)) }
    }
    case 'collections': return saved(viewer)
    case 'libraries': {
      const libraries = await catalog.libraries()
      return { rows: grid(libraries.map(group => ({
        kind: 'library', id: group.id, title: group.name,
        caption: `${group.type === 'movie' ? s.films : group.type === 'tv' ? s.series : s.music} · ${String(group.item_count)}`,
      })), 4) }
    }
  }
}
