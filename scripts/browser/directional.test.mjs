import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, movie, respond } from './catalog.mjs'
import { packaged, screen, withSession } from './fixtures.mjs'

for (const rtl of [false, true]) await test(`${rtl ? 'RTL' : 'LTR'} rails keep focus inside overscan and match columns`, async t => {
  const page = await screen(t)
  if (rtl) {
    await respond(page, 'me/preferences', { preferences: [{ key: 'interface.language', value: 'ar' }] })
    await page.addInitScript(() => { globalThis.IntersectionObserver = undefined })
  }
  const continuing = Array.from({ length: 10 }, (_, i) =>
    movie({ id: `c${i}`, position_seconds: 45, duration_seconds: 180 }))
  const featured = continuing.map((_, i) => ({ kind: 'movie', item: movie({ id: `f${i}` }) }))
  await respond(page, 'home', home({ continue_watching: continuing, featured }))
  await withSession(page)
  await page.locator(`html[lang=${rtl ? 'ar' : 'en'}] [data-row=spotlight] :focus`).waitFor()
  const key = () => page.locator('.tile:focus').getAttribute('data-key')
  await page.keyboard.press('ArrowDown')
  assert.equal(await key(), 'item:c0')
  for (let i = 0; i < 8; i++) await page.keyboard.press(rtl ? 'ArrowLeft' : 'ArrowRight')
  assert.equal(await key(), 'item:c8')
  const right = await page.locator('.tile:focus').boundingBox()
  const { width } = page.viewportSize()
  assert.ok(right.x + right.width <= width * 0.95 + 1)
  assert.ok(right.x >= width * 0.05 - 1)
  const column = right.x + right.width / 2
  const centers = await page.locator('[data-row=featured] .tile').evaluateAll(cards => cards.map(card => {
    const box = card.getBoundingClientRect()
    return box.left + box.width / 2
  }))
  const distances = centers.map(center => Math.abs(center - column))
  await page.keyboard.press('ArrowDown')
  assert.equal(await key(), `item:f${distances.indexOf(Math.min(...distances))}`)
  await page.keyboard.press('ArrowUp')
  assert.equal(await key(), 'item:c8')
  for (let i = 0; i < 5; i++) await page.keyboard.press(rtl ? 'ArrowRight' : 'ArrowLeft')
  const left = await page.locator('.tile:focus').boundingBox()
  assert.ok(left.x >= width * 0.05 - 1)
  assert.ok(left.x + left.width <= width * 0.95 + 1)
})

await test('search keeps selections and caret movement native until the right edge', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await withSession(page)
  await page.getByText('Search', { exact: true }).click()
  const query = page.getByLabel('Search by title')
  await query.fill('Bay')
  await page.keyboard.press('End')
  await page.keyboard.press('Shift+ArrowLeft')
  assert.equal(await query.evaluate(input => input.selectionStart), 2)
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator(':focus').getAttribute('data-key'), 'query')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator(':focus').getAttribute('data-key'), 'submit')
})

await test('webOS pointer movement follows buttons without interrupting typing or remote navigation', async t => {
  const page = await screen(t)
  await page.goto(packaged('webos'))
  const username = page.getByLabel('Username')
  await username.fill('sa')
  const submit = page.getByRole('button', { name: 'Sign in' })
  await submit.hover()
  await page.keyboard.type('m')
  assert.equal(await username.inputValue(), 'sam')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await submit.hover({ position: { x: 10, y: 10 } })
  assert.equal(await page.locator(':focus').innerText(), 'Sign in')
  await page.keyboard.press('ArrowRight')
  await submit.hover({ position: { x: 10, y: 10 } })
  assert.equal(await submit.evaluate(button => button.matches(':focus')), false)
})
