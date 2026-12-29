import assert from 'node:assert/strict'
import { filmEntry, home, listing, movie, respond, show } from './catalog.mjs'
import { screen, server, withSession } from './fixtures.mjs'

const root = `${server}/api/v1/collections`

export async function collectionScreen(t, { series = false, failAdd = false } = {}) {
  const page = await screen(t)
  const tv = { kind: 'tv', show: show(), episode_count: 1 }
  await respond(page, 'home', home({ featured: [tv] }))
  await respond(page, 'items/m', movie())
  await respond(page, 'items/m/playback-state', { position_seconds: 0 })
  await respond(page, 'shows/tv', { show: show(), seasons: [] })
  const writes = []
  let group = { id: 'c', name: 'Weekend', item_count: 0, created_at: 1, updated_at: 1 }
  const probe = series ? 'contains_show_id=tv' : 'contains_item_id=m'
  await respond(page, `collections?${probe}`, [
    { ...group, id: 'other', name: 'Archive', item_count: 1, contains_target: true },
    { ...group, contains_target: false },
  ])
  await page.route(`${root}/c/items?*`, route => route.fulfill({
    json: listing(group.item_count ? [series ? tv : filmEntry()] : []),
  }))
  await page.route(`${root}/c/items`, route => {
    const request = route.request()
    writes.push([request.method(), request.postDataJSON()])
    if (failAdd) {
      failAdd = false
      return route.fulfill({ status: 500 })
    }
    group.item_count = 1
    return route.fulfill({ status: 204 })
  })
  for (const url of [root, `${root}/c`]) {
    await page.route(url, route => {
      const request = route.request()
      assert.equal(request.headers().authorization, 'Bearer test-token')
      if (request.method() === 'GET') return route.fulfill({ json: url === root ? [] : group })
      writes.push([request.method(), request.postDataJSON()])
      group = { ...group, name: request.postDataJSON().name }
      return route.fulfill({ json: group, status: url === root ? 201 : 200 })
    })
  }
  await withSession(page)
  const press = name => page.getByRole('button', { name, exact: true }).click()
  return { page, writes, press }
}
