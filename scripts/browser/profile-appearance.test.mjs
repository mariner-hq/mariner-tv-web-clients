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

function background(locator) {
  return locator.evaluate(el => el.ownerDocument.defaultView.getComputedStyle(el).backgroundColor)
}

await test('remote previews built-in colors without saving; Back restores the original palette', async t => {
  const page = await openProfile(t)
  const palettes = [
    ['mariner-dark', '19, 19, 20'], ['mariner-light', '248, 250, 252'], ['forest', '8, 19, 14'],
    ['high-contrast', '0, 0, 0'], ['kid', '255, 247, 237'], ['midnight-cinema', '5, 9, 20'],
    ['paper', '250, 247, 242'], ['turtle', '20, 18, 16'], ['vaporwave', '20, 10, 30'],
  ]
  const writes = []
  await page.route(`${server}/api/v1/me/theme`, route => {
    writes.push(route.request().method())
    return route.fulfill({ status: 422 })
  })
  await respond(page, 'themes', palettes.map(([id]) => ({ id, name: id, css: 'body{display:none}' })))
  await page.getByText('Theme', { exact: true }).click()
  await page.locator('dialog').getByText('Default').waitFor()
  const preview = page.locator('.theme-preview svg')
  const initial = await preview.boundingBox()
  const swatches = await page.locator('.swatch').evaluateAll(nodes =>
    nodes.map(node => globalThis.getComputedStyle(node).backgroundImage))
  assert.equal(new Set(swatches).size, palettes.length)
  await page.keyboard.press('ArrowDown')
  for (const [id, rgb] of palettes) {
    await page.keyboard.press('ArrowDown')
    await page.locator('dialog button:focus').getByText(id, { exact: true }).waitFor()
    assert.equal(await background(page.locator('dialog .panel')), `rgb(${rgb})`)
    assert.deepEqual(await preview.boundingBox(), initial)
    const list = await page.locator('.theme-list').boundingBox()
    const focus = await page.locator('dialog button:focus').boundingBox()
    assert.ok(focus.y >= list.y && focus.y + focus.height <= list.y + list.height)
  }
  await page.keyboard.press('Escape')
  await page.locator('button:focus').filter({ hasText: 'Theme' }).waitFor()
  assert.equal(await background(page.locator('.account')), 'rgb(19, 19, 20)')
  assert.deepEqual(writes, [])
})

await test('saving Forest paints the TV and restores only that viewer’s palette on reload', async t => {
  const page = await openProfile(t)
  const viewer = user()
  await respond(page, 'themes', [{ id: 'forest', name: 'Forest' }])
  await page.route(`${server}/api/v1/me/theme`, route => {
    assert.equal(route.request().method(), 'PUT')
    assert.deepEqual(route.request().postDataJSON(), { theme_id: 'forest' })
    viewer.profile.theme_id = 'forest'
    return route.fulfill({ json: viewer.profile })
  })
  await respond(page, 'auth/me', viewer)
  await page.getByText('Theme', { exact: true }).click()
  await page.locator('dialog').getByText('Forest', { exact: true }).click()
  await page.locator('button:focus').filter({ hasText: 'Theme' }).waitFor()
  assert.equal(await background(page.locator('.account')), 'rgb(8, 19, 14)')
  await page.keyboard.press('Escape')
  await page.locator('#viewer:focus').waitFor()
  assert.equal(await background(page.locator('main')), 'rgb(8, 19, 14)')
  await page.reload()
  await page.locator('#viewer').waitFor()
  assert.equal(await background(page.locator('main')), 'rgb(8, 19, 14)')
  await respond(page, 'auth/me', { ...user(), profile: { id: 'other', display_name: 'Alex', theme_id: 'custom' } })
  await page.reload()
  await page.locator('#viewer').filter({ hasText: 'Alex' }).waitFor()
  assert.equal(await background(page.locator('main')), 'rgb(19, 19, 20)')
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
