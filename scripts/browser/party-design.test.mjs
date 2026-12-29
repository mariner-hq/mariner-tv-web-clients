import assert from 'node:assert/strict'
import { test } from 'node:test'
import { server } from './fixtures.mjs'
import { hold, root, setup } from './party.mjs'
import { respond } from './catalog.mjs'

await test('More focuses the next room and a refresh preserves the selected room across rows', async t => {
  const { page, detail } = await setup(t)
  await page.clock.install()
  const rooms = Array.from({ length: 10 }, (_, index) => ({
    ...detail, id: String(index), item_title: `Film ${index}`, created_by_name: 'Sky', seat_count: 2,
  }))
  await page.route(root, route => route.fulfill({ json: rooms }))
  await page.locator('#watch-party').click()
  await page.locator('[data-row=more] button').click()
  const selected = page.getByRole('button', { name: /Join Film 8/ }).and(page.locator(':focus'))
  await selected.waitFor()
  rooms.reverse()
  await page.clock.fastForward(16000)
  await page.locator('.room-card').first().getByText('Film 9').waitFor()
  await selected.waitFor()
  rooms.splice(1, 1)
  await page.clock.fastForward(16000)
  await page.locator('[data-row=create] button:focus').waitFor()
})

await test('start picking while the directory is loading, without losing the search on a late response', async t => {
  const { page } = await setup(t)
  const list = await hold(page, root)
  await page.locator('#watch-party').click()
  const request = await list()
  const create = page.getByRole('button', { name: 'Create party' })
  assert.ok(await create.isEnabled())
  await page.keyboard.press('Enter')
  await page.locator('.party input:focus').fill('coast')
  await request.fulfill({ json: [] })
  await page.locator('.party input:focus').waitFor()
  assert.equal(await page.locator('.party input').inputValue(), 'coast')
  await page.keyboard.press('Escape')
  await create.and(page.locator(':focus')).waitFor()
})

await test('authenticated room poster is shared with the lobby and only known avatars are loaded', async t => {
  const { page, detail } = await setup(t)
  detail.poster_url = '/api/v1/items/m/images/poster'
  detail.seats[0].avatar_key = '39'
  detail.seats.push({ user_id: 'friend', connected: true, ready: true, display_name: 'Sky', avatar_key: '../secret' })
  await respond(page, 'parties', [{ ...detail, created_by_name: 'Sky', seat_count: 2 }])
  await respond(page, 'parties/group/join', detail)
  await respond(page, 'parties/group', detail)
  let requests = 0
  await page.route(`${server}${detail.poster_url}`, route => {
    requests++
    assert.equal(route.request().headers().authorization, 'Bearer test-token')
    return route.fulfill({ path: 'platforms/webos/icon.png', contentType: 'image/png' })
  })
  await page.locator('#watch-party').click()
  await page.locator('.party img[src^=blob]').waitFor()
  await page.keyboard.press('ArrowDown')
  await page.locator('[data-row=join] button:focus').press('Enter')
  await page.locator('.seats img[src="avatars/39.webp"]').waitFor()
  assert.equal(await page.locator('.seats img').count(), 1)
  await page.locator('.party img[src^=blob]').waitFor()
  assert.equal(requests, 1)
  await page.getByRole('button', { name: 'Ready', exact: true }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).and(page.locator(':focus')).waitFor()
})
