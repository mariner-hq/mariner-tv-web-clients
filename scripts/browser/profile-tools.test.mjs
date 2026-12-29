import assert from 'node:assert/strict'
import { test } from 'node:test'
import { URL } from 'node:url'
import { home, movie, respond } from './catalog.mjs'
import { screen, server, withSession } from './fixtures.mjs'

async function profile(t) {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'me/preferences', { preferences: [] })
  await withSession(page)
  await page.locator('#viewer').click()
  await page.locator('.persona').getByText('S', { exact: true }).waitFor()
  return page
}

function device(id, name) {
  return { id, name, last_seen_at: 1700000000, active_session_count: 2 }
}

await test('device actions preserve this TV, confirm merge direction and retry unlink', async t => {
  const page = await profile(t)
  const rows = [device('tv', 'Lounge'), device('a', 'Office'), device('b', 'Desk')]
  await respond(page, 'me/sessions', [{ is_current: true, device_id: 'tv' }])
  await respond(page, 'me/devices', rows)
  const writes = []
  await page.route(`${server}/api/v1/me/devices/**`, route => {
    const request = route.request()
    writes.push([request.method(), request.url().split('/devices/')[1], request.postDataJSON()])
    if (writes.length === 1) rows[1].name = 'Studio'
    if (writes.length === 2) rows.pop()
    if (writes.length === 3) return route.fulfill({ status: 503 })
    if (writes.length === 4) rows.pop()
    return route.fulfill({ status: 204 })
  })
  await page.getByText('Devices', { exact: true }).click()
  const dialog = page.locator('dialog')
  const row = name => dialog.locator('section').filter({ hasText: name })
  await dialog.getByText('This TV', { exact: false }).waitFor()
  assert.equal(await row('Lounge').getByRole('button').count(), 1)
  await row('Office').getByText('Rename').click()
  await dialog.getByRole('textbox').fill(' Studio ')
  await page.keyboard.press('Enter')
  await row('Studio').locator('button:focus').waitFor()
  await row('Desk').getByText('Merge').click()
  await row('Studio').getByText('Keep').click()
  await page.keyboard.press('Escape')
  assert.equal(writes.length, 1)
  await row('Studio').getByText('Keep').click()
  await dialog.getByRole('button', { name: 'Merge' }).click()
  await row('Studio').getByText('Unlink').click()
  await dialog.getByText('Unlink', { exact: true }).click()
  await dialog.getByRole('alert').waitFor()
  await dialog.getByText('Unlink', { exact: true }).click()
  await row('Lounge').waitFor()
  assert.deepEqual(writes, [['PATCH', 'a', { name: 'Studio' }], ['POST', 'b/merge', { target_id: 'a' }],
    ['POST', 'a/revoke', null], ['POST', 'a/revoke', null]])
  await page.keyboard.press('Escape')
  await page.locator('button:focus').filter({ hasText: 'Devices' }).waitFor()
})

await test('a missing session link keeps device names editable and blocks destructive actions', async t => {
  const page = await profile(t)
  await respond(page, 'me/devices', [device('a', 'Office'), device('b', 'Kitchen')])
  await page.getByText('Devices', { exact: true }).click()
  const dialog = page.locator('dialog')
  await dialog.getByText('Office', { exact: true }).waitFor()
  assert.equal(await dialog.locator('section button').count(), 2)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await dialog.locator('input:focus').waitFor()
  await page.keyboard.press('Escape')
  await dialog.locator('[data-device=a]:focus').waitFor()
})

await test('unlink rechecks this TV before sending the request and Back restores the same action', async t => {
  const page = await profile(t)
  await respond(page, 'me/devices', [device('a', 'Office')])
  await respond(page, 'me/sessions', [{ is_current: true, device_id: 'tv' }])
  let writes = 0
  await page.route(`${server}/api/v1/me/devices/a/revoke`, route => {
    writes++
    return route.fulfill({ status: 204 })
  })
  await page.getByText('Devices', { exact: true }).click()
  const dialog = page.locator('dialog')
  await dialog.getByText('Unlink', { exact: true }).click()
  await respond(page, 'me/sessions', [{ is_current: true, device_id: 'a' }])
  await dialog.getByText('Unlink', { exact: true }).click()
  await dialog.getByRole('alert').waitFor()
  assert.equal(writes, 0)
  await page.keyboard.press('Escape')
  await dialog.locator('button:focus').filter({ hasText: 'Unlink' }).waitFor()
})

await test('activity filters mixed feeds before title lookup, preserves results on failure and opens details', async t => {
  const page = await profile(t)
  const entry = (id, user_id, item_id) => ({ id, event_name: 'stream.started', created_at: 1700000000,
    event_data: { user_id, item_id } })
  let attempts = 0
  await respond(page, 'items/m', movie())
  const requests = []
  page.on('request', request => { if (request.url().includes('/items/')) requests.push(request.url()) })
  await page.route(`${server}/api/v1/activity-feed?*`, route => {
    const query = new URL(route.request().url()).searchParams
    assert.equal(query.get('per_page'), '5')
    if (query.get('page') === '1') {
      if (++attempts === 1) return route.fulfill({ status: 503 })
      return route.fulfill({ json: { total: 6, items: [] } })
    }
    return route.fulfill({ json: { total: 6, items: [
      entry('1', 'other', 'private'), entry('2', 'viewer', 'm'),
      { ...entry('3', 'viewer', 'system'), event_name: 'library.scanned' },
    ] } })
  })
  await page.getByText('Activity', { exact: true }).click()
  const dialog = page.locator('dialog')
  await dialog.getByText('The Crossing', { exact: true }).waitFor()
  assert.deepEqual(requests, [`${server}/api/v1/items/m`])
  await dialog.getByText('Next page').click()
  await dialog.getByRole('alert').waitFor()
  await dialog.getByText('The Crossing', { exact: true }).waitFor()
  await dialog.getByText('Try again').click()
  await dialog.getByText('Nothing here yet.').waitFor()
  await dialog.getByText('Previous page').click()
  await dialog.getByText('Details').click()
  await page.getByText('Add to favorites').waitFor()
  assert.equal(await page.locator('.account').count(), 0)
})
