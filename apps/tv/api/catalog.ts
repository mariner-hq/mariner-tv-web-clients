import * as v from 'valibot'
import { endpoints as api } from './endpoints.ts'
import type { transport } from './transport.ts'

const text = v.string()
const count = v.number()
const optional = v.exactOptional(v.nullable(text))
const numeric = v.exactOptional(v.nullable(count))
const art = { id: text, year: numeric, overview: optional, poster_url: optional, backdrop_url: optional }
const item = v.object({
  ...art, library_id: text, title: v.nullable(text), missing_since: numeric, favorited: v.boolean(),
  position_seconds: numeric, duration_seconds: numeric, season_number: numeric, episode_number: numeric,
  show_title: optional,
})
const show = v.object({ ...art, title: text })
const season = v.object({ ...art, name: optional, season_number: count })
const entry = v.variant('kind', [
  v.object({ kind: v.literal('movie'), item }),
  v.object({ kind: v.literal('music'), item }),
  v.object({ kind: v.literal('tv'), show }),
])
const group = { id: text, name: text, item_count: count }
const library = v.object({ ...group, type: text })
const home = v.object({
  libraries: v.array(library), featured: v.array(entry), continue_watching: v.array(item),
  up_next: v.array(item), favorites: v.array(item),
  recently_added: v.array(v.object({ library, recently_added: v.array(entry) })),
})
const page = { total: count, offset: count, limit: count }
const items = v.object({ ...page, items: v.array(item) })
const entries = v.object({ ...page, items: v.array(entry) })
const credits = {
  genres: v.optional(v.array(v.object({ name: text })), []),
  cast: v.optional(v.array(v.object({ name: text })), []),
}

export type Feed = v.InferOutput<typeof home>
export type Show = v.InferOutput<typeof show>
export type Season = v.InferOutput<typeof season>
export const pageSize = 24

export function catalog({ read, request }: ReturnType<typeof transport>) {
  const paging = (offset: number) => `?offset=${String(offset)}&limit=${String(pageSize)}`
  return {
    home: () => read(home, api.home),
    libraries: () => read(v.array(library), api.libraries),
    collections: () => read(v.array(v.object(group)), api.collections),
    list: (kind: 'library' | 'collection', id: string, offset: number) =>
      read(entries, api[kind], { id, query: paging(offset) }),
    search: (term: string, offset: number) =>
      read(entries, api.search, { query: `${paging(offset)}&q=${encodeURIComponent(term)}` }),
    favorites: (offset: number) => read(items, api.favorites, { query: paging(offset) }),
    item: (id: string) => read(v.object({ ...item.entries, ...credits }), api.item, { id }),
    show: (id: string) => read(v.object({ show, seasons: v.array(season), ...credits }), api.show, { id }),
    season: (id: string) => read(v.object({ season, show: v.object({ title: text }) }), api.season, { id }),
    episodes: (id: string, offset: number) => read(items, api.episodes, { id, query: paging(offset) }),
    setFavorite: (id: string, value: boolean) => request(value ? api.favorite : api.unfavorite, { id }),
  }
}

export type Catalog = ReturnType<typeof catalog>
