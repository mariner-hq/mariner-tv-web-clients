import { progress, type HomeFeed, type VideoItem } from '../../../packages/home/index.ts'
import type { Feed, RelatedSource, Season, Show } from '../api/catalog.ts'
import { strings as s } from '../strings.ts'

export interface Target {
  kind: 'item' | 'show' | 'season' | 'library' | 'collection' | 'playlist' | 'genre' | 'person' | 'genres' | 'people'
  id: string
  title: string
}

export interface Card extends Target {
  episodeSeason?: string
  seasonId?: string
  showId?: string
  poster?: string | null | undefined
  backdrop?: string | null | undefined
  overview?: string | null | undefined
  caption?: string
  fraction?: number
  resumeSeconds?: number
  unavailable?: boolean
  favorite?: boolean
}

export interface Row {
  id: string
  title: string
  cards: Card[]
  wide?: boolean
}

export function libraryCard(group: Feed['libraries'][number]): Card {
  const type = group.type === 'movie' ? s.films : group.type === 'tv' ? s.series : s.music
  return { kind: 'library', id: group.id, title: group.name, caption: `${type} · ${String(group.item_count)}` }
}

export interface View {
  related?: RelatedSource
  seasons?: string[]
  firstEpisode?: Card
  hero?: Card
  label?: string
  rows: Row[]
  total?: number
  favorite?: boolean
  credits?: string
  facts?: string[]
  parent?: Target
  suggestion?: string | null | undefined
  warning?: string
}

function labels(media: VideoItem | Show) {
  const episode = 'episode_number' in media ? media.episode_number : null
  const season = 'season_number' in media ? media.season_number : null
  const number = episode == null ? '' : `${s.episode} ${String(episode)}`
  const context = season == null ? '' : `${s.season} ${String(season)}`
  return { number, context }
}

export function titleCard(kind: 'item' | 'show', media: VideoItem | Show): Card {
  const { number, context } = labels(media)
  const show = 'show_title' in media ? media.show_title : null
  const unavailable = 'missing_since' in media && media.missing_since != null
  return {
    kind, id: media.id, title: media.title || number || s.untitled, unavailable,
    backdrop: media.backdrop_url, poster: media.poster_url, overview: media.overview,
    caption: [unavailable ? s.unavailable : '', show, context, media.title ? number : '', media.year]
      .filter(Boolean).join(' · '),
  }
}

export function seasonCard(season: Season): Card {
  return {
    kind: 'season', id: season.id, title: season.name || `${s.season} ${String(season.season_number)}`,
    caption: [season.name ? `${s.season} ${String(season.season_number)}` : '', season.year].filter(Boolean).join(' · '),
    backdrop: season.backdrop_url, poster: season.poster_url, overview: season.overview,
  }
}

export function entryCard(entry: HomeFeed['featured'][number]): Card {
  return entry.kind === 'tv' ? titleCard('show', entry.show) : itemCard(entry.item)
}

export function itemCard(item: VideoItem) {
  const card = titleCard('item', item)
  if (item.season_id) card.episodeSeason = item.season_id
  if (item.season_id && !item.art_chain_resolved) card.seasonId = item.season_id
  if (item.favorited) card.favorite = true
  const saved = progress(item)
  if (saved) {
    card.fraction = saved.fraction
    card.resumeSeconds = saved.position
  }
  return card
}

export function cardId(card: Target) {
  return `${card.kind}:${card.id}`
}
