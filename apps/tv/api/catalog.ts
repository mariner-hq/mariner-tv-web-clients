import * as v from 'valibot'
import * as api from './operations.ts'
import { RequestError, type transport } from './transport.ts'

const text = v.string()
const count = v.number()
const optional = v.exactOptional(v.nullable(text))
const numeric = v.exactOptional(v.nullable(count))
const art = { id: text, year: numeric, overview: optional, poster_url: optional, backdrop_url: optional,
  content_rating: optional, mariner_score: numeric, original_language: optional }
const item = v.object({
  ...art, library_id: text, title: v.nullable(text), missing_since: numeric, favorited: v.boolean(),
  position_seconds: numeric, duration_seconds: numeric, season_number: numeric, episode_number: numeric,
  show_title: optional, season_id: optional, runtime: numeric, tagline: optional,
  art_chain_resolved: v.exactOptional(v.boolean()),
})
const show = v.object({ ...art, title: text, average_runtime: numeric, original_network: optional })
const season = v.object({ ...art, name: optional, season_number: count })
const entry = v.variant('kind', [
  v.object({ kind: v.literal('movie'), item }),
  v.object({ kind: v.literal('music'), item }),
  v.object({ kind: v.literal('tv'), show, episode_count: numeric }),
])
const group = { id: text, name: text, item_count: count }
const library = v.object({ ...group, type: text })
const home = v.object({
  libraries: v.array(library), featured: v.array(entry), continue_watching: v.array(item),
  up_next: v.array(item), favorites: v.array(item),
  recently_added: v.array(v.object({ library, recently_added: v.array(entry) })),
})
const page = { total: count, offset: count, limit: count }
export const items = v.object({ ...page, items: v.array(item) })
export const entries = v.object({ ...page, items: v.array(entry) })
const person = v.object({ id: text, name: text, headshot_url: optional, credit_count: numeric })
export const searchResults = v.object({ ...entries.entries, people: v.optional(v.array(person), []), suggestion: optional })
const credit = { person_id: optional, name: text, headshot_url: optional }
const credits = {
  genres: v.optional(v.array(v.object({ id: optional, name: text })), []),
  cast: v.optional(v.array(v.object({ ...credit, character_name: optional })), []),
  crew: v.optional(v.array(v.object({ ...credit, job: optional })), []),
}

export type Feed = v.InferOutput<typeof home>
export type Person = v.InferOutput<typeof person>
export type Details = v.InferOutput<typeof item>
export type Show = v.InferOutput<typeof show>
export interface RelatedSource {
  kind: 'movie' | 'tv'
  id: string
  genre: string | undefined
}
export type Season = v.InferOutput<typeof season>
export const pageSize = 24
export interface PeopleOptions {
  role: '' | 'actor' | 'director' | 'writer'
  sort: 'credits' | 'name' | 'recent'
}

function peopleQuery(options?: PeopleOptions) {
  if (!options) return ''
  const role = options.role ? `&role=${options.role}` : ''
  const direction = options.sort === 'name' ? 'asc' : 'desc'
  return `${role}&sort=${options.sort}&direction=${direction}`
}

export function catalog({ read, request, revision }: ReturnType<typeof transport>) {
  const paging = (offset: number) => `?offset=${String(offset)}&limit=${String(pageSize)}`
  let recent: { feed: Promise<Feed>; revision: number; until: number } | undefined
  function feed(suggestion = false) {
    if (suggestion && recent && recent.revision === revision() && recent.until > Date.now()) return recent.feed
    const result = read(home, api.home)
    recent = { feed: result, revision: revision(), until: Date.now() + 20000 }
    void result.catch(() => { if (recent?.feed === result) recent = undefined })
    return result
  }
  return {
    home: () => feed(),
    suggestions: () => feed(true),
    forgetSuggestions: () => { recent = undefined },
    libraries: () => read(v.array(library), api.libraries),
    genres: () => read(v.array(v.object({ ...group, image_url: optional })), api.genres),
    people: (offset: number, options?: PeopleOptions) =>
      read(v.object({ ...page, people: v.array(person) }), api.people, { query: paging(offset) + peopleQuery(options) }),
    person: (id: string) => read(person, api.personDetail, { id }),
    async related({ kind, id, genre }: RelatedSource) {
      try {
        if (kind === 'movie') return (await read(entries, api.related, { id })).items
        const shows = await read(v.array(show), api.relatedShows, { id })
        return shows.map(show => ({ kind, show }))
      } catch (error) {
        if (!genre || !(error instanceof RequestError && error.status === 404)) throw error
        const page = await read(entries, api.genre, { id: genre, query: paging(0) })
        return page.items.filter(entry => kind === 'movie' || entry.kind === 'tv')
      }
    },
    list: (kind: 'person' | 'genre' | 'collection', id: string, offset: number) =>
      read(entries, ({ person: api.person, genre: api.genre, collection: api.collection } as const)[kind], { id, query: paging(offset) }),
    favorites: (offset: number, sort?: string) => sort
      ? read(items, api.browseFavorites, { body: { scope: { kind: 'favorites' }, offset, limit: pageSize, sorts: [sort] } })
      : read(items, api.favorites, { query: paging(offset) }),
    item: (id: string) => read(v.object({ ...item.entries, ...credits, album_id: optional, track_number: numeric }), api.item, { id }),
    show: (id: string) => read(v.object({ show, seasons: v.array(season), ...credits }), api.show, { id }),
    seasons: (id: string) => read(v.array(season), api.seasons, { id }),
    season: (id: string) => read(v.object({ season, show: v.object({ id: optional, title: text }), ...credits }), api.season, { id }),
    episodes: (id: string, offset: number) => read(items, api.episodes, { id, query: paging(offset) }),
    setFavorite: (id: string, value: boolean) => request(value ? api.favorite : api.unfavorite, { id }),
  }
}

export type Catalog = ReturnType<typeof catalog>
