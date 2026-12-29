import assert from 'node:assert/strict'
import { test } from 'node:test'
import { episode, filmEntry, listing, movie, respond, season, show } from './catalog.mjs'
import { hold, root, setup } from './party.mjs'

await test('Back out of the picker during creation leaves the late room', async t => {
  const { page, detail } = await setup(t)
  await respond(page, 'search?*', listing([filmEntry()]))
  await pick(page)
  const pending = await hold(page, root)
  await page.locator('[data-row=join] button:focus').press('Enter')
  const route = await pending()
  await page.keyboard.press('Escape')
  const left = page.waitForRequest(`${root}/group/leave`)
  await route.fulfill({ json: detail })
  await left
  await page.locator('[data-row=create] button:focus').waitFor()
})

async function open(page) {
  await page.getByText('Search', { exact: true }).click()
  await page.locator('article').getByText('Watch Together').click()
  await page.getByText('Create party').click()
  await page.locator('input:focus').waitFor()
}

async function pick(page) {
  await open(page)
  await page.locator('input:focus').fill('harbour')
  await page.keyboard.press('Enter')
}

await test('directory picker skips missing titles and music, and creates a movie room', async t => {
  const { page } = await setup(t)
  await respond(page, 'search?*', listing([
    { kind: 'music', item: movie({ id: 'song' }) },
    { kind: 'movie', item: movie({ missing_since: 1 }) }, filmEntry(),
  ]))
  await pick(page)
  await page.locator('[data-row=join] button:focus').waitFor()
  assert.equal(await page.locator('[data-row=join]').count(), 1)
  await page.keyboard.press('Enter')
  await page.getByText('Lobby', { exact: true }).waitFor()
})

await test('directory picker drills into series, restores focus on Back and creates an episode room', async t => {
  const { page, detail } = await setup(t)
  let searches = 0
  page.on('request', request => { if (request.url().includes('/search?')) searches++ })
  detail.item_id = 'e1'
  await respond(page, 'search?*', listing([filmEntry(), { kind: 'tv', show: show() }]))
  await respond(page, 'shows/tv', { show: show(), seasons: [season()] })
  await respond(page, 'seasons/s1/items?*', listing([episode()]))
  await pick(page)
  await page.getByText('Harbour').click()
  await page.getByText('Season 1').waitFor()
  await page.keyboard.press('Escape')
  for (const id of ['tv', 's1', 'e1']) {
    await page.locator(`[data-id=${id}]:focus`).waitFor()
    await page.keyboard.press('Enter')
  }
  await page.getByText('Lobby', { exact: true }).waitFor()
  assert.equal(searches, 1)
})

await test('quick picks use the cached feed and repeated Select cannot submit twice', async t => {
  const { page } = await setup(t)
  const requests = []
  page.on('request', request => {
    if (request.url().endsWith('/home') || request.url().includes('/search?') ||
      (request.url() === root && request.method() === 'POST')) requests.push(request.url())
  })
  await open(page)
  await page.locator('[data-id=m]').waitFor()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.locator('[data-id=m]:focus').waitFor()
  const pending = await hold(page, root)
  await page.keyboard.press('Enter')
  const route = await pending()
  await page.locator('[data-id=m][aria-disabled=true]').waitFor()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await route.fulfill({ status: 500 })
  await page.getByRole('alert').waitFor()
  assert.deepEqual(requests, [root])
})

await test('browse movies by remote, page past unavailable items and return', async t => {
  const { page } = await setup(t)
  const offsets = []
  await page.route('**/api/v1/browse', route => {
    const body = route.request().postDataJSON()
    assert.equal(body.filter.children[0].value.value, 'movie')
    offsets.push(body.offset)
    const missing = { kind: 'movie', item: movie({ missing_since: 1 }) }
    return route.fulfill({ json: listing([body.offset ? filmEntry() : missing], body.offset, 25) })
  })
  await open(page)
  for (const key of ['ArrowDown', 'ArrowRight', 'Enter']) await page.keyboard.press(key)
  await page.locator('button:focus:text("Next page")').waitFor()
  await page.keyboard.press('Enter')
  await page.locator('[data-id=m]:focus').waitFor()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.locator('button:focus:text("Next page")').waitFor()
  assert.deepEqual(offsets, [0, 24, 0])
})

await test('a late search cannot take focus from a new draft or leave quick picks active', async t => {
  const { page } = await setup(t)
  const pending = await hold(page, '**/api/v1/search?*')
  await pick(page)
  const route = await pending()
  assert.equal(await page.locator('[data-row=join]').count(), 0)
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.locator('input:focus').fill('another title')
  await route.fulfill({ json: listing([{ kind: 'tv', show: show() }]) })
  await page.locator('[data-id=tv]').waitFor()
  assert.equal(await page.locator('input:focus').inputValue(), 'another title')
})
