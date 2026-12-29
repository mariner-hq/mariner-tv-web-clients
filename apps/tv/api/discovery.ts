import * as v from 'valibot'
import { entries, items, pageSize, searchResults } from './catalog.ts'
import { endpoints as api } from './endpoints.ts'
import type { transport } from './transport.ts'

const choice = v.object({ id: v.string(), name: v.string() })
type Choice = v.InferOutput<typeof choice>
export interface Filters {
  genre?: Choice
  person?: Choice
  kind?: 'movie' | 'tv' | 'music'
  year?: number
  watched?: boolean
  favorites?: true
  sort?: 'title_asc' | 'title_desc' | 'year_desc' | 'year_asc' | 'added_desc' | 'rating_desc' | 'runtime_asc'
}

type Comparison =
  | ['title', 'contains', 'text', string]
  | ['library' | 'kind', 'eq', 'text', string]
  | ['genre' | 'person', 'in', 'text_list', string[]]
  | ['year', 'gte' | 'lte', 'number', number]
  | ['watched', 'eq', 'bool', boolean]

function clause(...[field, operator, type, value]: Comparison) {
  return { kind: 'clause', field, operator, value: { type, value } }
}

function filterTree(filters: Filters, term: string, library?: string) {
  const { genre, person, year, watched, kind } = filters
  const children = []
  if (term) children.push(clause('title', 'contains', 'text', term))
  if (library) children.push(clause('library', 'eq', 'text', library))
  if (genre) children.push(clause('genre', 'in', 'text_list', [genre.id]))
  if (person) children.push(clause('person', 'in', 'text_list', [person.id]))
  if (kind) children.push(clause('kind', 'eq', 'text', kind))
  // Numeric fields only accept comparisons; bound both ends to the same year.
  if (year) children.push(clause('year', 'gte', 'number', year), clause('year', 'lte', 'number', year))
  if (watched !== undefined) children.push(clause('watched', 'eq', 'bool', watched))
  return children.length ? { kind: 'group', conjunction: 'and', children } : undefined
}

function paging(offset: number) {
  return `?offset=${String(offset)}&limit=${String(pageSize)}`
}

export function discovery({ read }: ReturnType<typeof transport>) {
  async function browse(filters: Filters, offset: number, term: string, id?: string) {
    const body = {
      offset, limit: pageSize, sorts: filters.sort ? [filters.sort] : [],
      filter: filterTree(filters, term, filters.favorites ? id : undefined),
    }
    if (filters.favorites) {
      const page = await read(items, api.browseFavorites, { body: { ...body, scope: { kind: 'favorites' } } })
      // Flat favorites (including episodes) use entryCard's single-item branch.
      const cards = page.items.map((item): v.InferOutput<typeof entries>['items'][number] => ({ kind: 'movie', item }))
      return { ...page, items: cards, people: [] }
    }
    const scope = id ? { kind: 'library', id } : { kind: 'all' }
    const page = await read(entries, api.browse, { body: { ...body, scope } })
    return { ...page, people: [] }
  }

  function search(term: string, offset: number, filters: Filters = {}): Promise<v.InferOutput<typeof searchResults>> {
    const { kind, ...advanced } = filters
    if (Object.keys(advanced).length || (!term && kind)) return browse(filters, offset, term)
    if (!term) return Promise.resolve({ items: [], total: 0, offset, limit: pageSize, people: [] })
    const query = `${paging(offset)}&q=${encodeURIComponent(term)}${kind ? `&type=${kind}` : ''}`
    return read(searchResults, api.search, { query })
  }

  return {
    search,
    library: (id: string, offset: number, term: string, filters: Filters = {}) => term || Object.keys(filters).length
      ? browse(filters, offset, term, id) : read(entries, api.library, { id, query: paging(offset) }),
    filterGenres: () => read(v.array(choice), api.genres),
  }
}

export type Discovery = ReturnType<typeof discovery>
