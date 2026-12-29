import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, respond } from './catalog.mjs'
import { screen, server, user, withSession } from './fixtures.mjs'

async function openProfile(t, preferences = []) {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'me/preferences', { preferences })
  await withSession(page)
  await page.locator('#viewer').click()
  await page.locator('[data-row=account] button:focus').waitFor()
  return page
}

await test('gallery retains the focused portrait across row changes and reopens at the saved choice', async t => {
  const page = await openProfile(t)
  await page.route(`${server}/api/v1/me/profile`, route =>
    route.fulfill({ json: { ...user().profile, ...route.request().postDataJSON() } }))
  const dialog = page.locator('dialog')
  await page.getByText('Avatar', { exact: true }).click()
  const rows = dialog.locator('[data-row=avatars]')
  assert.equal(await rows.count(), 12)
  assert.equal(await rows.last().locator('img[loading=lazy]').count(), 7)
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowDown')
  const target = await dialog.locator('button:focus').getAttribute('aria-label')
  const focused = dialog.locator(`[aria-label="${target}"]:focus`)
  await page.setViewportSize({ width: 960, height: 540 })
  await rows.nth(13).waitFor()
  await focused.waitFor()
  assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), true)
  await page.keyboard.press('Enter')
  await page.locator('.persona img').waitFor()
  await page.keyboard.press('Enter')
  await focused.waitFor()
  assert.equal(await focused.getAttribute('aria-pressed'), 'true')
  const box = await focused.boundingBox()
  const header = await dialog.locator('[data-row=appearance]').boundingBox()
  assert.ok(box.y >= header.y + header.height)
  await page.keyboard.press('Escape')
  await page.locator('button:focus').filter({ hasText: 'Avatar' }).waitFor()
})

await test('theme choices distinguish profile descriptions from TV rendering and reject mismatched saves', async t => {
  const page = await openProfile(t)
  await respond(page, 'themes', [
    { id: 'sun', name: 'Sunrise', description: 'Warm colors', active: true },
    { id: 'high-contrast', name: 'Bright' },
  ])
  await respond(page, 'me/theme', { ...user().profile, theme_id: 'sun' })
  await page.getByText('Theme', { exact: true }).click()
  const rows = page.locator('[data-row=themes]')
  await rows.filter({ hasText: 'Warm colors' }).getByText('This TV · Mariner Dark').waitFor()
  const bright = rows.filter({ hasText: 'Bright' })
  await bright.getByText('This TV · High contrast').waitFor()
  await bright.getByRole('button').click()
  await page.locator('dialog').getByRole('alert').waitFor()
  assert.equal(await page.locator('main.contrast').count(), 0)
  await rows.locator('[aria-pressed=true]').getByText('Default').waitFor()
})

await test('volume wraps within advertised profile limits and keeps the draft until saved', async t => {
  const key = 'playback.default_volume'
  const page = await openProfile(t, [{ key, hidden: false, value: 80, min: 20, max: 80 }])
  const row = page.locator(`[data-row="${key}"]`)
  await row.getByRole('button', { name: 'Default volume +' }).click()
  await row.getByText('Unsaved').waitFor()
  assert.equal(await row.locator('output').innerText(), '20%')
  await row.getByText('+10').click()
  assert.equal(await row.locator('output').innerText(), '30%')
  await row.getByRole('button', { name: 'Default volume −' }).click()
  await row.getByText('−10').click()
  assert.equal(await row.locator('output').innerText(), '20%')
  await row.getByRole('button', { name: 'Default volume −' }).click()
  assert.equal(await row.locator('output').innerText(), '80%')
  await row.locator('[aria-disabled=true]').waitFor()
})
