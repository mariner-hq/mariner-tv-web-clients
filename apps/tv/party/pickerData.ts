import type { Catalog, Feed } from '../api/catalog.ts'
import type { Discovery } from '../api/discovery.ts'
import { cardId, seasonCard, titleCard, type Card } from '../browse/cards.ts'
import { strings as s } from '../strings.ts'

export interface Sources { catalog: Catalog; discovery: Discovery }
export interface Query {
  term: string
  kind?: 'movie' | 'tv'
  parent?: Card
  series?: string
  offset: number
}
export interface Results { choices: Card[]; total: number; limit: number }

function titles(entries: Feed['featured']) {
  const choices: Card[] = []
  for (const entry of entries) {
    if (entry.kind === 'music') continue
    const show = entry.kind === 'tv'
    const card = show ? titleCard('show', entry.show) : titleCard('item', entry.item)
    if (card.unavailable) continue
    const rating = show ? entry.show.content_rating : entry.item.content_rating
    card.caption = [show ? s.series : s.films, card.caption, rating].filter(Boolean).join(' · ')
    choices.push(card)
  }
  return choices
}

function all(choices: Card[]) {
  return { choices, total: choices.length, limit: choices.length }
}

function suggestions(feed: Feed) {
  const picks = new Map<string, Card>()
  const libraries = new Map(feed.libraries.map(library => [library.id, library.type]))
  function add(card: Card) {
    if (!card.unavailable && !picks.has(cardId(card))) picks.set(cardId(card), card)
  }
  titles(feed.featured).forEach(add)
  for (const item of [...feed.up_next, ...feed.continue_watching, ...feed.favorites]) {
    const kind = libraries.get(item.library_id)
    if (kind === 'movie' || kind === 'tv') add(titleCard('item', item))
  }
  for (const group of feed.recently_added) {
    if (picks.size >= 12) break
    titles(group.recently_added).forEach(add)
  }
  return all(Array.from(picks.values()).slice(0, 12))
}

function illustrated(card: Card, parent: Card) {
  if (card.poster || card.backdrop) return card
  return { ...card, poster: parent.poster, backdrop: parent.backdrop }
}

export async function load({ catalog, discovery }: Sources, query: Query): Promise<Results> {
  const { parent, term, kind, offset } = query
  if (parent?.kind === 'show') {
    const { seasons } = await catalog.show(parent.id)
    return all(seasons.map(season => {
      const card = seasonCard(season)
      card.caption = [season.name ? `${s.season} ${String(season.season_number)}` : '', season.year]
        .filter(Boolean).join(' · ')
      return illustrated(card, parent)
    }))
  }
  if (parent) {
    const page = await catalog.episodes(parent.id, offset)
    const choices = page.items.filter(item => item.missing_since == null)
      .map(item => illustrated(titleCard('item', { ...item, show_title: null, season_number: null }), parent))
    return { ...page, choices }
  }
  if (!term && !kind) return suggestions(await catalog.suggestions())
  const page = await discovery.search(term, offset, kind ? { kind } : {})
  return { ...page, choices: titles(page.items) }
}
