import assert from 'node:assert/strict'
import { server, screen, withSession } from './fixtures.mjs'
import { films, home, listing, respond, filmEntry, movie } from './catalog.mjs'

export async function discoveryPage(t) {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'libraries', [films()])
  await respond(page, 'libraries/films/items?offset=0&limit=24', listing([filmEntry()]))
  const requests = []
  for (const path of ['browse', 'browse/favorites']) {
    await page.route(`${server}/api/v1/${path}`, route => {
      const request = route.request()
      assert.equal(request.method(), 'POST')
      assert.equal(request.headers().authorization, 'Bearer test-token')
      const body = request.postDataJSON()
      requests.push(body)
      const item = movie({ title: `Result ${requests.length}`, favorited: path !== 'browse' })
      const result = path === 'browse' ? { kind: 'movie', item } : item
      return route.fulfill({ json: listing([result], body.offset, 25) })
    })
  }
  await withSession(page)
  return { page, requests }
}

export function filter(page, key) {
  return page.locator(`[data-row=filters] [data-key="${key}"]`)
}

export async function result(page, number) {
  await page.getByText(`Result ${number}`, { exact: true }).waitFor()
}
