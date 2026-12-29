import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, movie, respond } from './catalog.mjs'
import { screen, server, withSession } from './fixtures.mjs'
import { finish } from './playback.mjs'

function snapshot() {
  const base = { source: 'default', hidden: false, options: [] }
  return { preferences: [
    { ...base, key: 'playback.autoplay_next', value: true },
    { ...base, key: 'playback.next_up_wait', value: 10, min: 5, max: 10 },
    { ...base, key: 'playback.on_finish', value: 'stay', options: ['stay', 'home', 'details'] },
    { ...base, key: 'onboarding.tour_completed', value: true, hidden: true },
  ] }
}

await test('profile settings respect server bounds, keep failed edits and reset to confirmed defaults', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'me/preferences', snapshot())
  const writes = []
  const key = 'playback.next_up_wait'
  await page.route(`${server}/api/v1/me/preferences/${key}`, route => {
    const request = route.request()
    const reset = request.method() === 'DELETE'
    writes.push([request.method(), request.postDataJSON()])
    if (writes.length === 1) return route.fulfill({ status: 500 })
    return route.fulfill({ json: { key, applied: true, value: reset ? 10 : 5, source: reset ? 'default' : 'profile' } })
  })
  await withSession(page)
  await page.locator('#viewer').click()
  const row = page.locator(`[data-row="${key}"]`)
  await row.waitFor()
  assert.equal(await page.locator('.account section').count(), 3)
  for (const step of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'Enter']) await page.keyboard.press(step)
  assert.equal(await row.locator('output').innerText(), '5 s')
  assert.equal(writes.length, 0)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await page.getByRole('alert').waitFor()
  await page.keyboard.press('Enter')
  await row.locator('[aria-disabled=true]').waitFor()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await row.getByText('Default').waitFor()
  assert.equal(await row.locator('output').innerText(), '10 s')
  assert.deepEqual(writes, [['PUT', { value: 5 }], ['PUT', { value: 5 }], ['DELETE', null]])
  await page.keyboard.press('Escape')
  await page.locator('#viewer:focus').waitFor()
})

await test('a confirmed finish preference returns to details after natural completion', async t => {
  const { page, log } = await finish(t, false, 50, 'details')
  await respond(page, 'items/m', movie())
  await page.getByText('Add to favorites').waitFor()
  assert.equal(log.saves.at(-1).position_seconds, 50)
  assert.equal(await page.locator('video').count(), 0)
})
