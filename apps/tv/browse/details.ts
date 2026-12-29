import type { Catalog, Details, Person, Show } from '../api/catalog.ts'
import { strings as s } from '../strings.ts'
import { itemCard, seasonCard, titleCard, type Card, type Row, type Target, type View } from './cards.ts'

export function grid(cards: Card[], columns = 6): Row[] {
  const rows = []
  for (let i = 0; i < cards.length; i += columns) {
    rows.push({ id: `line:${String(i)}`, title: '', cards: cards.slice(i, i + columns) })
  }
  return rows
}

export function personCard(person: Person): Card {
  return { kind: 'person', id: person.id, title: person.name, poster: person.headshot_url,
    caption: person.credit_count ? String(person.credit_count) : '' }
}

type Credits = Pick<Awaited<ReturnType<Catalog['item']>>, 'cast' | 'crew' | 'genres'>

function contributors(people: (Credits['cast'][number] & Credits['crew'][number])[]) {
  const unique = new Map<string, Card>()
  for (const person of people) {
    const id = person.person_id
    if (!id || unique.has(id)) continue
    unique.set(id, { kind: 'person', id, title: person.name, poster: person.headshot_url,
      caption: person.character_name || person.job || '' })
  }
  return Array.from(unique.values())
}

function chapters(cards: Card[], episodes: boolean) {
  const rows = grid(cards, episodes ? 4 : 6)
  if (rows[0]) rows[0].title = episodes ? s.episodeList : s.seasons
  if (episodes) for (const row of rows) row.wide = true
  return rows
}

function related(data: Credits): Row[] {
  const genres: Card[] = []
  for (const genre of data.genres) {
    if (genre.id) genres.push({ kind: 'genre', title: genre.name, id: genre.id })
  }
  return [
    { id: 'cast', title: s.cast, cards: contributors(data.cast) },
    { id: 'crew', title: s.crew, cards: contributors(data.crew) },
    { id: 'genres', title: s.genres, cards: genres },
  ].filter(row => row.cards.length)
}

function metadata(data: Details | Show, runtime: number | null | undefined, credits: Credits) {
  const rating = data.mariner_score == null ? '' : `${String(Math.round(data.mariner_score))}/100`
  const minutes = runtime ? `${String(runtime)} min` : ''
  return [data.content_rating, minutes, rating, data.original_language?.toUpperCase(),
    ...credits.genres.map(genre => genre.name)].filter(Boolean).join(' · ')
}

function movieGenre(item: Awaited<ReturnType<Catalog['item']>>) {
  if (item.season_id || item.episode_number != null || item.season_number != null ||
    item.album_id || item.track_number != null) return
  return item.genres.find(genre => genre.id)?.id
}

export async function details(api: Catalog, { id, kind }: Target, offset: number): Promise<View> {
  if (kind === 'item') {
    const item = await api.item(id)
    const view: View = { hero: itemCard(item), rows: related(item), favorite: item.favorited,
      credits: metadata(item, item.runtime, item) }
    const genre = movieGenre(item)
    if (genre) view.relatedGenre = genre
    if (item.season_id) view.parent = { kind: 'season', id: item.season_id, title: item.show_title || s.season }
    return view
  }
  if (kind === 'show') {
    const data = await api.show(id)
    const ordered = data.seasons.slice().sort((a, b) => (a.season_number || Infinity) - (b.season_number || Infinity))
    return { hero: titleCard('show', data.show), seasons: ordered.map(season => season.id),
      rows: [...chapters(data.seasons.map(seasonCard), false), ...related(data)],
      credits: metadata(data.show, data.show.average_runtime, data) }
  }
  const [data, page] = await Promise.all([api.season(id), api.episodes(id, offset)])
  const view: View = { hero: seasonCard(data.season), seasons: [id], label: data.show.title, total: page.total,
    rows: [...chapters(page.items.map(itemCard), true), ...related(data)] }
  const first = page.items.find(item => item.missing_since == null)
  if (!offset && first) view.firstEpisode = itemCard(first)
  if (data.show.id) view.parent = { kind: 'show', id: data.show.id, title: data.show.title }
  return view
}
