import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, respond } from './catalog.mjs'
import { screen, server, user, withSession } from './fixtures.mjs'

async function account(t) {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'me/preferences', { preferences: [] })
  await withSession(page)
  await page.locator('#viewer').click()
  await page.locator('[data-row=account] button:focus').waitFor()
  const profile = { ...user().profile, display_name: 'Sam Lee', avatar_key: null, kind: 'kid' }
  await respond(page, 'auth/me', { ...user(), profile })
  return { page, profile, dialog: page.locator('dialog') }
}

await test('remote browses packaged portraits, retries without losing focus and clears to initials', async t => {
  const { page, profile, dialog } = await account(t)
  const writes = []
  await page.route(`${server}/api/v1/me/profile`, route => {
    const body = route.request().postDataJSON()
    writes.push(body)
    if (writes.length === 1) return route.fulfill({ status: 503 })
    return route.fulfill({ json: { ...profile, ...body } })
  })
  for (const step of ['ArrowUp', 'Enter', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(step)
  await dialog.locator('[aria-label="Avatar 38"]:focus').waitFor()
  const images = dialog.locator('img')
  assert.equal(await images.count(), 83)
  await images.evaluateAll(nodes => Promise.all(nodes.map(img => img.decode())))
  await page.keyboard.press('Enter')
  await dialog.getByRole('alert').waitFor()
  await page.keyboard.press('Enter')
  await page.locator('.persona img[src="avatars/38.webp"]').waitFor()
  await page.locator('#viewer img[src="avatars/38.webp"]').waitFor()
  await page.locator('.persona').getByText('Child').waitFor()
  await page.keyboard.press('Enter')
  await dialog.locator('[aria-label="Avatar 38"][aria-pressed=true]').waitFor()
  await dialog.getByRole('button', { name: 'Use initials' }).click()
  await page.locator('.persona').getByText('SL', { exact: true }).waitFor()
  assert.equal(await page.locator('#viewer img').count(), 0)
  assert.deepEqual(writes, ['38', '38', null].map(avatar_key => ({ display_name: 'Sam Lee', avatar_key })))
})

await test('avatar writes stop on a changed viewer and Back restores the picker trigger', async t => {
  const { page, dialog } = await account(t)
  await respond(page, 'auth/me', { ...user(), id: 'other' })
  let writes = 0
  await page.route(`${server}/api/v1/me/profile`, route => { writes++; return route.fulfill({ status: 500 }) })
  await page.getByText('Avatar', { exact: true }).click()
  await dialog.getByRole('button', { name: 'Avatar 12-1', exact: true }).click()
  await dialog.getByRole('alert').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('button:focus').filter({ hasText: 'Avatar' }).waitFor()
  assert.equal(writes, 0)
})

await test('watch summary retries independently and charts the latest six months', async t => {
  const { page } = await account(t)
  const retry = page.getByRole('button', { name: 'Hours watched · Try again' })
  await retry.waitFor()
  const monthly = Array.from({ length: 7 }, (_, index) => ({ month: `2026-0${index + 1}`, watched_seconds: index * 3600 }))
  await respond(page, 'me/stats', { total_watched_seconds: 75600, total_plays: 3, total_completed_items: 2, monthly })
  await retry.click()
  await page.locator('.months').getByText('2026-07 · 6').waitFor()
  assert.equal(await page.locator('.months span').count(), 6)
  await page.locator('button:focus').filter({ hasText: 'Avatar' }).waitFor()
})

await test('catalog themes apply after confirmation and reset with null', async t => {
  const { page, dialog, profile } = await account(t)
  await respond(page, 'themes', [{ id: 'high-contrast', name: 'Bright' }])
  const writes = []
  await page.route(`${server}/api/v1/me/theme`, route => {
    const body = route.request().postDataJSON()
    writes.push(body)
    return route.fulfill({ json: { ...profile, ...body } })
  })
  await page.getByText('Theme', { exact: true }).click()
  await dialog.getByText('Bright').click()
  await dialog.waitFor({ state: 'detached' })
  await page.locator('main.contrast').waitFor()
  await page.keyboard.press('Enter')
  await dialog.getByText('Default').click()
  await dialog.waitFor({ state: 'detached' })
  await page.locator('main:not(.contrast)').waitFor()
  assert.deepEqual(writes, [{ theme_id: 'high-contrast' }, { theme_id: null }])
})

await test('password checks confirmation, keeps the session on rejection and clears fields on success', async t => {
  const { page, dialog } = await account(t)
  const writes = []
  await page.route(`${server}/api/v1/me/password`, route => {
    writes.push(route.request().postDataJSON())
    return writes.length === 1 ? route.fulfill({ status: 401 }) : route.fulfill({ json: { status: 'password_changed' } })
  })
  await page.getByText('Change password').click()
  await dialog.getByLabel('Current password').fill('incorrect')
  await dialog.getByLabel('New password').fill('replacement')
  await dialog.getByLabel('Repeat password').fill('typo')
  await page.keyboard.press('Enter')
  await dialog.getByText('Passwords do not match.').waitFor()
  await dialog.getByLabel('Repeat password').fill('replacement')
  await page.keyboard.press('Enter')
  await dialog.getByText('Check your current password.').waitFor()
  await dialog.getByLabel('Current password').fill('previous')
  await page.keyboard.press('Enter')
  await dialog.getByText('Saved').waitFor()
  assert.equal(await dialog.locator('input').count(), 0)
  assert.ok(!JSON.stringify(await page.context().storageState()).includes('replacement'))
  assert.deepEqual(writes, ['incorrect', 'previous'].map(current_password => ({ current_password, new_password: 'replacement' })))
})
