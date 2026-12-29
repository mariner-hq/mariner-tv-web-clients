import type { Catalog } from '../api/catalog.ts'
import { entryCard, itemCard, seasonCard, titleCard, type Card, type Target, type View } from './cards.ts'
import { homeView } from './home.ts'

export const tabs = ['home', 'libraries', 'search', 'collections', 'favorites'] as const
export type Tab = typeof tabs[number]
export type Destination = Target | { kind: Tab }
export interface Route {
  destination: Destination
  offset: number
  term: string
}

function grid(cards: Card[]): View {
  const rows = []
  for (let i = 0; i < cards.length; i += 6) {
    rows.push({ id: `line:${String(i)}`, title: '', cards: cards.slice(i, i + 6) })
  }
  return { rows }
}

function credits(data: { cast: { name: string }[]; genres: { name: string }[] }) {
  return data.genres.concat(data.cast.slice(0, 5)).map(person => person.name).join(' · ')
}

async function details(api: Catalog, target: Target, offset: number): Promise<View> {
  const { id, kind } = target
  if (kind === 'item') {
    const item = await api.item(id)
    return { hero: itemCard(item), rows: [], favorite: item.favorited, credits: credits(item) }
  }
  if (kind === 'show') {
    const data = await api.show(id)
    return { hero: titleCard('show', data.show), ...grid(data.seasons.map(seasonCard)), credits: credits(data) }
  }
  if (kind === 'season') {
    const [data, page] = await Promise.all([api.season(id), api.episodes(id, offset)])
    return { hero: seasonCard(data.season), label: data.show.title, total: page.total,
      ...grid(page.items.map(itemCard)) }
  }
  const page = await api.list(kind, id, offset)
  return { total: page.total, ...grid(page.items.map(entryCard)) }
}

export async function loadPage(api: Catalog, { destination, offset, term }: Route): Promise<View> {
  if ('id' in destination) return details(api, destination, offset)
  switch (destination.kind) {
    case 'home': return homeView(await api.home())
    case 'search': {
      if (!term) return { rows: [] }
      const page = await api.search(term, offset)
      return { total: page.total, ...grid(page.items.map(entryCard)) }
    }
    case 'favorites': {
      const page = await api.favorites(offset)
      return { total: page.total, ...grid(page.items.map(itemCard)) }
    }
    case 'libraries':
    case 'collections': {
      const library = destination.kind === 'libraries'
      const groups = library ? await api.libraries() : await api.collections()
      return grid(groups.map(group => ({
        kind: library ? 'library' : 'collection', id: group.id, title: group.name, caption: String(group.item_count),
      })))
    }
  }
}
