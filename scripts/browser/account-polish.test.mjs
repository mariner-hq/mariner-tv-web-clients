import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, respond } from './catalog.mjs'
import { screen, server, user, withSession } from './fixtures.mjs'

async function open(t) {
  const page = await screen(t, { viewport: { width: 960, height: 540 } })
  const viewer = user()
  viewer.profile = { ...viewer.profile, display_name: 'Sam Lee '.repeat(8), kind: 'grandparent', avatar_key: '39' }
  await respond(page, 'home', home())
  await respond(page, 'me/preferences', { preferences: [
    { key: 'interface.language', value: 'en', hidden: false },
    { key: 'playback.default_volume', value: 70, hidden: false, source: 'default' },
  ] })
  const monthly = Array.from({ length: 6 }, (_, i) => ({ month: `2026-0${i + 1}`, watched_seconds: i * 3600 }))
  await respond(page, 'me/stats', { total_watched_seconds: 54000, total_plays: 1200, total_completed_items: 10, monthly })
  await withSession(page, 'browser', viewer)
  await page.locator('#viewer').waitFor()
  const sheet = page.locator('link[href="Account.css"]')
  assert.equal(await sheet.count(), 0)
  await page.locator('#viewer').click()
  await page.locator('.months').waitFor()
  await sheet.waitFor({ state: 'attached' })
  await page.locator('[data-row=account] button:focus').waitFor()
  return page
}

await test('Back discards only the focused draft, keeps focus and leaves confirmed values intact', async t => {
  const page = await open(t)
  const row = page.locator('[data-row="playback.default_volume"]')
  await row.waitFor()
  for (const key of ['ArrowDown', 'Enter', 'ArrowDown', 'Enter']) await page.keyboard.press(key)
  assert.equal(await row.locator('output').innerText(), '60%')
  await page.keyboard.press('Escape')
  await row.getByText('Default', { exact: true }).waitFor()
  assert.equal(await row.locator('output').innerText(), '70%')
  assert.equal(await row.locator('button:focus').innerText(), '−10')
  await page.getByText('Unsaved', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#viewer:focus').waitFor()
})

await test('portrait, watch totals, chart and actions fit across interface languages', async t => {
  const page = await open(t)
  const key = 'interface.language'
  await page.route(`${server}/api/v1/me/preferences/${key}`, route => route.fulfill({
    json: { key, applied: true, source: 'profile', value: route.request().postDataJSON().value },
  }))
  const language = page.locator(`[data-row="${key}"]`)
  await language.waitFor()
  for (const code of ['en', 'fr', 'de', 'pt', 'ar', 'es']) {
    if (code !== 'en') {
      await language.getByText('+', { exact: true }).click()
      await language.locator('[aria-disabled=false]').click()
    }
    await page.locator(`html[lang="${code}"]`).waitFor({ state: 'attached' })
    await page.locator('[data-row=account] > button').first().focus()
    await page.keyboard.press('ArrowUp')
    await page.locator('[data-row=personal] > button:focus').waitFor()
    const account = page.locator('.account')
    assert.ok(await account.evaluate(panel => panel.scrollWidth <= panel.clientWidth), code)
    const portrait = await account.locator('.persona img').boundingBox()
    assert.ok(portrait.width > 85, code)
    const bars = await account.locator('.months i').evaluateAll(nodes => nodes.map(node => node.offsetWidth))
    assert.equal(bars[0], 0)
    assert.ok(bars[5] > bars[4])
    assert.ok(await account.locator('.stats span, [data-row=personal] > button, [data-row=account] > button')
      .evaluateAll(nodes => nodes.every(node => {
        const rect = node.getBoundingClientRect()
        return rect.top >= 0 && rect.bottom < globalThis.innerHeight * .95 && node.scrollWidth <= node.clientWidth + 1
      })), code)
  }
})
