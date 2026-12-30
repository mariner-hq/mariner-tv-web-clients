import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, movie, respond } from './catalog.mjs'
import { screen, server, user, withSession } from './fixtures.mjs'
import { finish } from './playback.mjs'

await test('profile shows viewer statistics and preserves the latest avatar on a name change', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'me/preferences', snapshot())
  await respond(page, 'me/stats', { total_watched_seconds: 5400, total_plays: 3, total_completed_items: 2 })
  const viewer = user()
  viewer.profile.max_content_rating = 'PG'
  await withSession(page, 'browser', viewer)
  const profile = { ...viewer.profile, avatar_key: '2-1' }
  await respond(page, 'auth/me', { id: 'viewer', username: 'sam', profile })
  await page.route(`${server}/api/v1/me/profile`, route => {
    assert.deepEqual(route.request().postDataJSON(), { display_name: 'Sami', avatar_key: '2-1' })
    return route.fulfill({ json: { ...profile, display_name: 'Sami' } })
  })
  await page.locator('#viewer').click()
  const limit = page.getByText('Rating limit: PG', { exact: true })
  await limit.waitFor()
  await page.locator('.stats').getByText('1.5', { exact: true }).waitFor()
  await page.locator('[data-key=identity]').click()
  await page.getByLabel('Display name', { exact: true }).fill('Sami')
  await page.keyboard.press('Enter')
  await page.locator('[data-key=identity]:focus').waitFor()
  await limit.waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#viewer:focus').getByText('Sami').waitFor()
})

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

async function profile(t) {
  const page = await screen(t)
  await respond(page, 'home', home())
  const pref = (key, value, options = []) => ({ key, value, options, hidden: false, source: 'default' })
  const preferences = [
    pref('interface.language', ''),
    ...snapshot().preferences,
    pref('playback.resume_behaviour', 'ask', ['ask', 'restart']),
    pref('playback.default_volume', 70),
    pref('subtitles.default_mode', 'always', ['off', 'always', 'foreign_audio']),
    { ...pref('subtitles.preferred_language', 'fre'), source: 'profile' },
    pref('subtitles.prefer_forced', false),
    pref('home.ordering', 'smart', ['smart', 'recent']),
    pref('subtitles.experimental', true),
  ]
  await respond(page, 'me/preferences', { preferences })
  const writes = []
  await page.route(`${server}/api/v1/me/preferences/*`, route => {
    const request = route.request()
    const key = request.url().split('/').at(-1)
    const reset = request.method() === 'DELETE'
    writes.push([key, request.method(), request.postDataJSON()])
    const value = reset ? '' : request.postDataJSON().value
    return route.fulfill({ json: { key, applied: true, value, source: reset ? 'default' : 'profile' } })
  })
  await withSession(page)
  await page.locator('#viewer').click()
  await page.locator('[data-row="home.ordering"]').waitFor()
  return { page, writes, row: key => page.locator(`[data-row="${key}"]`) }
}

await test('saving and resetting the interface language relabels the open profile', async t => {
  const { page, row, writes } = await profile(t)
  const key = 'interface.language'
  const setting = row(key)
  await setting.getByText('−', { exact: true }).click()
  await setting.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('dialog', { name: 'Ajustes del perfil' }).waitFor()
  await setting.getByRole('button', { name: 'Restablecer' }).click()
  await page.getByRole('dialog', { name: 'Profile settings' }).waitFor()
  assert.equal(await setting.locator('output').innerText(), 'Device default')
  assert.deepEqual(writes, [[key, 'PUT', { value: 'es' }], [key, 'DELETE', null]])
})

await test('an unconfirmed interface language stays editable in the original language', async t => {
  const { page, row } = await profile(t)
  const key = 'interface.language'
  const setting = row(key)
  await page.route(`${server}/api/v1/me/preferences/${key}`, route => {
    assert.deepEqual(route.request().postDataJSON(), { value: 'es' })
    return route.fulfill({ json: { key, applied: false, value: 'es', source: 'profile' } })
  })
  await setting.getByText('−', { exact: true }).click()
  await setting.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('alert').waitFor()
  assert.equal(await setting.locator('output').innerText(), 'Español')
  await setting.getByRole('button', { name: 'Interface language +' }).click()
  await setting.getByText('Device default').waitFor()
  assert.equal(await page.getByRole('alert').count(), 0)
})

await test('remote reaches the last profile setting and returns without scrolling the library', async t => {
  const { page, row, writes } = await profile(t)
  const panel = page.getByRole('dialog')
  assert.equal(await panel.locator('section').count(), 10)
  const initial = await page.evaluate(() => globalThis.scrollY)
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowDown')
  const last = row('home.ordering')
  await last.locator('button:focus').waitFor()
  assert.ok(await panel.evaluate(el => el.scrollTop > 0))
  assert.ok(await last.evaluate(el => el.getBoundingClientRect().bottom < globalThis.innerHeight * .96))
  for (const key of ['ArrowRight', 'Enter', 'ArrowRight', 'Enter']) await page.keyboard.press(key)
  await last.getByText('Saved', { exact: true }).waitFor()
  assert.deepEqual(writes, [['home.ordering', 'PUT', { value: 'recent' }]])
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp')
  await row('account').locator('button:focus').waitFor()
  assert.equal(await panel.evaluate(el => el.scrollTop), 0)
  assert.equal(await page.evaluate(() => globalThis.scrollY), initial)
})

await test('profile edits use the server tokens, retain an unfamiliar language and reset to no preference', async t => {
  const { row, writes } = await profile(t)
  const language = row('subtitles.preferred_language')
  assert.equal(await language.locator('output').innerText(), 'fre')
  assert.equal(await row('interface.language').locator('output').innerText(), 'Device default')
  await language.getByText('Reset').click()
  await language.getByText('No preference').waitFor()
  const changes = [
    ['playback.resume_behaviour', 'restart'],
    ['playback.default_volume', 71],
    ['subtitles.default_mode', 'foreign_audio'],
    ['subtitles.preferred_language', 'en'],
    ['subtitles.prefer_forced', true],
  ]
  for (const [key] of changes) {
    const setting = row(key)
    await setting.getByText('+', { exact: true }).click()
    await setting.getByText('Unsaved').waitFor()
    await setting.getByRole('button', { name: 'Save' }).click()
    await setting.getByText('Saved', { exact: true }).waitFor()
  }
  assert.deepEqual(writes, [
    ['subtitles.preferred_language', 'DELETE', null],
    ...changes.map(([key, value]) => [key, 'PUT', { value }]),
  ])
})
