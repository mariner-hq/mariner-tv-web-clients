import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, respond, withCredits } from './catalog.mjs'
import { screen, withSession } from './fixtures.mjs'

for (const value of ['de', 'fr']) {
  await test(`${value} Resume, Start over, Watch Together and Favorite share one remote row`, async t => {
    const page = await screen(t)
    await respond(page, 'me/preferences', { preferences: [{ key: 'interface.language', value }] })
    await respond(page, 'home', home())
    await respond(page, 'items/m', withCredits(1))
    await respond(page, 'items/m/playback-state', { position_seconds: 80, duration_seconds: 180, completed: false })
    await withSession(page)
    await page.locator(`html[lang=${value}] .hero [data-key="item:m"]`).click()
    await page.locator('[data-key=restart]').waitFor()
    const actions = page.locator('.detail [data-row=spotlight] button')
    for (const width of [1280, 1920]) {
      await page.setViewportSize({ width, height: width * 9 / 16 })
      const tops = await actions.evaluateAll(buttons => buttons.map(button => button.offsetTop))
      assert.equal(tops.length, 4)
      assert.equal(new Set(tops).size, 1)
    }
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
    await page.locator('[data-key=favorite]:focus').waitFor()
  })
}

await test('Arabic details display the runtime with the local minute abbreviation', async t => {
  const page = await screen(t)
  await respond(page, 'me/preferences', { preferences: [{ key: 'interface.language', value: 'ar' }] })
  await respond(page, 'home', home())
  await respond(page, 'items/m', withCredits(1))
  await withSession(page)
  await page.getByText('التفاصيل', { exact: true }).click()
  await page.locator('.facts').getByText('120 د', { exact: true }).waitFor()
})

await test('details put shared viewing next to Play and show the actual metadata and cast roles', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'items/m', {
    ...withCredits(1), tagline: 'Follow the signal', mariner_score: 84, original_language: 'fr',
    cast: [{ person_id: 'p', name: 'Alex Rivera', character_name: 'Keeper' }],
  })
  await withSession(page)
  await page.getByText('Details', { exact: true }).click()
  await page.locator('.detail [data-key=play]:focus').waitFor()
  await page.keyboard.press('ArrowRight')
  await page.locator('.detail [data-key=party]:focus').waitFor()
  assert.deepEqual(await page.locator('.facts bdi').allTextContents(), ['2026', 'PG-13', '120 min', '84/100', 'FR'])
  await page.keyboard.press('ArrowRight')
  await page.getByRole('button', { name: 'Add to favorites' }).and(page.locator(':focus')).waitFor()
  await page.locator('[data-row=cast]').getByText('Keeper').waitFor()
  await page.getByText('More', { exact: true }).click()
  await page.getByRole('dialog').getByText(/A lighthouse/).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-key=expand]:focus').waitFor()
})
