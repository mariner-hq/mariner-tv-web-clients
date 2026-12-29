import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, movie, respond } from './catalog.mjs'
import { screen, withSession } from './fixtures.mjs'

await test('translated spotlight actions fit between navigation and the first rail at 720p', async t => {
  const page = await screen(t)
  const item = movie({
    title: 'The Crossing: The Last Lighthouse Keeper and the Signal from the Far Shore',
    overview: 'A strange signal across the bay. '.repeat(12),
    position_seconds: 45, duration_seconds: 180,
  })
  await respond(page, 'home', home({ continue_watching: [item] }))
  await withSession(page)
  await page.locator('[data-key=play]:focus').waitFor()
  for (const language of ['en', 'fr', 'de', 'es', 'pt', 'ar']) {
    await respond(page, 'me/preferences', { preferences: [{ key: 'interface.language', value: language }] })
    await page.reload()
    await page.locator(`html[lang=${language}] [data-key=play]:focus`).waitFor()
    const layout = await page.evaluate(async () => {
      const doc = globalThis.document
      await doc.fonts.ready
      const box = selector => doc.querySelector(selector).getBoundingClientRect()
      return {
        top: box('.eyebrow').top - box('nav').bottom,
        bottom: box('.hero + section h2').top - box('[data-row=spotlight]').bottom,
        rail: box('.tile').bottom,
        width: doc.body.scrollWidth,
      }
    })
    assert.ok(layout.top >= 6 && layout.bottom >= 8, `${language}: ${JSON.stringify(layout)}`)
    assert.ok(layout.rail <= 720 * .95)
    assert.equal(layout.width, 1280)
    await page.keyboard.press('ArrowDown')
    await page.locator('.tile:focus').waitFor()
    assert.equal(await page.evaluate(() => globalThis.scrollY), 0)
  }
})
