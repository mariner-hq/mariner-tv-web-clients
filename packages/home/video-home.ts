// Fields consumed from GET /api/v1/home (HomeResponse). The transport owns
// decoding; selection has no dependency on the network, clock or TV runtime.
interface Title {
  readonly id: string
  readonly title: string | null
  readonly poster_url?: string | null
  readonly backdrop_url?: string | null
  readonly overview?: string | null
  readonly year?: number | null
}

export interface VideoItem extends Title {
  readonly art_chain_resolved?: boolean
  readonly favorited?: boolean
  readonly library_id: string
  readonly missing_since?: number | null
  readonly position_seconds?: number | null
  readonly duration_seconds?: number | null
  readonly show_title?: string | null
  readonly season_number?: number | null
  readonly season_id?: string | null
  readonly episode_number?: number | null
}

type VideoFeature =
  | { readonly kind: 'tv'; readonly show: Title & { readonly title: string } }
  | { readonly kind: 'movie'; readonly item: VideoItem }

type Featured = VideoFeature | { readonly kind: 'music'; readonly item: VideoItem }

export interface HomeFeed {
  readonly libraries: readonly { readonly id: string; readonly type: string }[]
  readonly continue_watching: readonly VideoItem[]
  readonly up_next: readonly VideoItem[]
  readonly featured: readonly Featured[]
}

export function progress(item: VideoItem) {
  const { position_seconds: position, duration_seconds: duration } = item
  if (position == null || duration == null || !Number.isFinite(position)
      || !Number.isFinite(duration) || position <= 0 || position >= duration) return undefined
  return { position, fraction: position / duration, remaining: duration - position }
}

export function suggestedEpisode(feed: Pick<HomeFeed, 'continue_watching' | 'up_next'>, seasons: readonly string[]) {
  const allowed = new Set(seasons)
  const available = (item: VideoItem) => item.missing_since == null && !!item.season_id && allowed.has(item.season_id)
  return feed.continue_watching.find(item => available(item) && progress(item)) ?? feed.up_next.find(available)
}

function dailyFeature(entries: readonly Featured[], playable: (item: VideoItem) => boolean, now: number) {
  const choices = entries.filter((entry): entry is VideoFeature =>
    entry.kind === 'tv' || (entry.kind === 'movie' && playable(entry.item)))
  if (!choices.length) return undefined
  const day = Number.isFinite(now) ? Math.floor(now / 86_400_000) : 0
  const entry = choices[((day % choices.length) + choices.length) % choices.length]
  return entry && { kind: 'featured' as const, entry }
}

export function videoHome(feed: HomeFeed, nowMilliseconds: number) {
  const libraries = new Set(feed.libraries
    .filter(library => library.type === 'movie' || library.type === 'tv')
    .map(library => library.id))
  const playable = (item: VideoItem) => item.missing_since == null && libraries.has(item.library_id)
  const continuing = feed.continue_watching.filter(playable).map(item => ({ item, progress: progress(item) }))
  const upNext = feed.up_next.filter(playable)
  const resume = continuing.find(card => card.progress)
  const next = upNext[0]
  const spotlight = resume?.progress
    ? { kind: 'resume' as const, item: resume.item, progress: resume.progress }
    : next
      ? { kind: 'next' as const, item: next }
      : dailyFeature(feed.featured, playable, nowMilliseconds)
  return { continuing, upNext, spotlight }
}
