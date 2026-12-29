import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, withSession } from './fixtures.mjs'
import { home, respond } from './catalog.mjs'

await test('the TV guide enlarges titles locally and restores the trigger on Back', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await withSession(page)
  const size = () => page.locator('.tile b').first().evaluate(node => parseFloat(globalThis.getComputedStyle(node).fontSize))
  const before = await size()
  await page.locator('#viewer').click()
  const guide = page.getByRole('button', { name: 'TV guide' })
  await guide.click()
  await page.locator('.guide [data-dismiss]:focus').waitFor()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await page.locator('.guide [aria-pressed=true]').waitFor()
  await page.keyboard.press('Escape')
  await guide.and(page.locator(':focus')).waitFor()
  await page.keyboard.press('Escape')
  assert.ok(await size() > before)
  await page.reload()
  assert.ok(await size() > before)
})
