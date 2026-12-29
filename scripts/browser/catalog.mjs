import assert from 'node:assert/strict'
import { server } from './fixtures.mjs'

export function movie(overrides = {}) {
  return {
    id: 'm', library_id: 'films', title: 'The Crossing', favorited: false,
    year: 2026, overview: 'A lighthouse keeper follows a strange signal across the bay.',
    ...overrides,
  }
}

export const films = () => ({ id: 'films', name: 'Movies', type: 'movie', item_count: 25 })
export const show = () => ({ id: 'tv', title: 'Harbour' })
export const season = () => ({ id: 's1', season_number: 1 })
export const episode = () => movie({ id: 'e1', title: null, episode_number: 1 })
export const listing = (items, offset = 0, total = items.length) => ({ items, offset, total, limit: 24 })
export const filmEntry = () => ({ kind: 'movie', item: movie() })

export function withCredits(count = 394) {
  const crew = Array.from({ length: count }, (_, i) => ({ person_id: `p${i}`, name: `Contributor ${i}`, job: 'Editor' }))
  return movie({ crew, genres: [{ id: 'g', name: 'Drama' }], runtime: 120, content_rating: 'PG-13',
    overview: 'A lighthouse keeper follows a strange signal across the bay. '.repeat(7) })
}

export function home(overrides = {}) {
  return {
    libraries: [films()], recently_added: [], favorites: [], featured: [],
    continue_watching: [movie({ position_seconds: 45, duration_seconds: 180 }), movie({ id: 'n', title: 'Night Sky' })],
    up_next: [], ...overrides,
  }
}

export async function respond(page, path, result) {
  await page.route(`${server}/api/v1/${path}`, route => {
    assert.equal(route.request().headers().authorization, 'Bearer test-token')
    return route.fulfill({ json: result })
  })
}
