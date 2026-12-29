import assert from 'node:assert/strict'
import { test } from 'node:test'
import { respond } from './catalog.mjs'
import { server } from './fixtures.mjs'
import { player } from './playback.mjs'

async function open(page) {
  await page.getByText('Search', { exact: true }).click()
  await page.locator('article').getByText('Watch Together').click()
}

await test('unavailable party directory blocks creation and lets the viewer retry after an outage', async t => {
  const { page } = await player(t)
  const calls = []
  await page.route(`${server}/api/v1/parties`, route => {
    calls.push(route.request().method())
    if (calls.length === 1) return route.fulfill({ status: 404 })
    if (calls.length === 2) return route.abort()
    return route.fulfill({ json: [] })
  })
  await open(page)
  await page.getByText('Unavailable on this server or account.').waitFor()
  const create = page.getByRole('button', { name: 'Create party' })
  assert.ok(await create.isDisabled())
  await page.getByText('Try again').click()
  await page.getByText(/Cannot reach Mariner/).waitFor()
  assert.ok(await create.isDisabled())
  await page.getByText('Try again').click()
  await page.getByText('No parties available').waitFor()
  assert.ok(await create.isEnabled())
  assert.deepEqual(calls, ['GET', 'GET', 'GET'])
})

for (const missing of ['MediaSource', 'ReadableStream', 'TextDecoder']) {
  await test(`TV without ${missing} gives an explanation before taking a seat`, async t => {
    const { page } = await player(t)
    await page.evaluate(key => { globalThis[key] = undefined }, missing)
    await open(page)
    await page.getByText(/Try another device/).waitFor()
    assert.ok(await page.getByRole('button', { name: 'Create party' }).isDisabled())
    await page.keyboard.press('Escape')
    await page.locator('article [data-key=party]:focus').waitFor()
  })
}

await test('a server without a working room stream cannot leave a viewer in a fake lobby', async t => {
  const { page } = await player(t)
  const room = { id: 'group', state: 'lobby', item_id: 'm', item_title: 'The Crossing',
    seats: [{ user_id: 'viewer', display_name: 'Sam', ready: false, connected: false }],
    duration_seconds: 120, recent_chat: [] }
  await respond(page, 'parties', [{ ...room, seat_count: 1, created_by_name: 'Alex' }])
  await respond(page, 'parties/group/join', room)
  await page.route(`${server}/api/v1/parties/group/events`, route => route.fulfill({ status: 204 }))
  await open(page)
  await page.getByRole('button', { name: /Join The Crossing/ }).click()
  await page.getByText(/Playback failed/).waitFor()
  const left = page.waitForRequest(`${server}/api/v1/parties/group/leave`)
  await page.keyboard.press('Enter')
  await left
})
