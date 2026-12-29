import assert from 'node:assert/strict'
import { screen, server, withSession } from './fixtures.mjs'
import { filmEntry, home, listing, respond } from './catalog.mjs'

export async function collections(t, saved, failOnce = false) {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'collections', [])
  await respond(page, 'genres', [{ id: 'g1', name: 'Drama', item_count: 1 }])
  await respond(page, 'smart-playlists/p/items?offset=0&limit=24', listing([filmEntry()]))
  const writes = []
  await page.route(/\/api\/v1\/smart-playlists(\/p)?$/, route => {
    const request = route.request()
    assert.equal(request.headers().authorization, 'Bearer test-token')
    assert.ok(request.url().startsWith(server))
    const method = request.method()
    const detail = request.url().endsWith('/p')
    if (method === 'GET') return route.fulfill({ json: detail ? saved : [saved].filter(Boolean) })
    assert.equal(method, detail ? 'PUT' : 'POST')
    const body = request.postDataJSON()
    writes.push(body)
    if (failOnce && writes.length === 1) return route.fulfill({ status: 422 })
    saved = { ...body, id: 'p', sorts: body.sorts.join(',') || null, created_at: 1, updated_at: 2 }
    return route.fulfill({ status: detail ? 200 : 201, json: saved })
  })
  await withSession(page)
  await page.getByRole('button', { name: 'Collections', exact: true }).click()
  return { page, writes }
}
