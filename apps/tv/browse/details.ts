import type { Catalog, Details, Person, RelatedSource, Show } from '../api/catalog.ts'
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
  const unique = new Map<string, { card: Card; roles: Set<string> }>()
  for (const person of people) {
    const id = person.person_id
    if (!id) continue
    let entry = unique.get(id)
    if (!entry) {
      entry = { card: { kind: 'person', id, title: person.name }, roles: new Set() }
      unique.set(id, entry)
    }
    entry.card.poster ||= person.headshot_url
    const role = person.character_name || person.job
    if (role) entry.roles.add(role)
  }
  return Array.from(unique.values(), ({ card, roles }) => ({ ...card, caption: Array.from(roles).join(' · ') }))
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
  const minutes = runtime ? `${String(runtime)} ${s.minuteUnit}` : ''
  const facts = [data.content_rating, minutes, rating, data.original_language?.toUpperCase()]
    .filter((value): value is string => !!value)
  return { facts, credits: credits.genres.map(genre => genre.name).join(' · ') }
}

function recommendations(item: Awaited<ReturnType<Catalog['item']>>): RelatedSource | undefined {
  if (item.missing_since != null || item.season_id || item.episode_number != null || item.season_number != null ||
    item.album_id || item.track_number != null) return
  return { kind: 'movie', id: item.id, genre: item.genres.find(genre => genre.id)?.id ?? undefined }
}

function film(item: Awaited<ReturnType<Catalog['item']>>): View {
  const view: View = { hero: itemCard(item), rows: related(item), favorite: item.favorited,
    ...metadata(item, item.runtime, item) }
  if (item.tagline) view.label = item.tagline
  const seed = recommendations(item)
  if (seed) view.related = seed
  if (item.season_id) view.parent = { kind: 'season', id: item.season_id, title: item.show_title || s.season }
  return view
}

export async function details(api: Catalog, { id, kind }: Target, offset: number): Promise<View> {
  if (kind === 'item') return film(await api.item(id))
  if (kind === 'show') {
    const data = await api.show(id)
    const ordered = data.seasons.slice().sort((a, b) => (a.season_number || Infinity) - (b.season_number || Infinity))
    return { hero: titleCard('show', data.show), seasons: ordered.map(season => season.id),
      related: { kind: 'tv', id: data.show.id, genre: data.genres.find(genre => genre.id)?.id ?? undefined },
      rows: [...chapters(data.seasons.map(season => ({ ...seasonCard(season), showId: id,
        poster: season.poster_url || data.show.poster_url, backdrop: season.backdrop_url || data.show.backdrop_url })), false), ...related(data)],
      label: data.show.original_network || s.series, ...metadata(data.show, data.show.average_runtime, data) }
  }
  const [data, page] = await Promise.all([api.season(id), api.episodes(id, offset)])
  const hero = seasonCard(data.season)
  if (data.show.id) hero.showId = data.show.id
  const cards = page.items.map(item => {
    const card = itemCard(item)
    if (item.art_chain_resolved) return card
    delete card.seasonId
    if (data.show.id) card.showId = data.show.id
    card.poster ||= hero.poster
    card.backdrop ||= hero.backdrop
    return card
  })
  const view: View = { hero, seasons: [id], label: data.show.title, total: page.total,
    rows: [...chapters(cards, true), ...related(data)] }
  const first = page.items.find(item => item.missing_since == null)
  if (!offset && first) view.firstEpisode = itemCard(first)
  if (data.show.id) view.parent = { kind: 'show', id: data.show.id, title: data.show.title }
  return view
}
