import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, movie, respond } from './catalog.mjs'
import { screen, user, withSession } from './fixtures.mjs'

await test('forced colors retain a focus outline through Home, details and Back', async t => {
  const page = await screen(t, { forcedColors: 'active' })
  await respond(page, 'home', home())
  await respond(page, 'items/m', movie())
  await withSession(page)
  async function outlined(selector) {
    const focused = page.locator(`${selector}:focus`)
    await focused.waitFor()
    assert.ok(await focused.evaluate(node => {
      const style = globalThis.getComputedStyle(node)
      return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2
    }), selector)
  }
  await outlined('[data-key=play]')
  assert.equal(await page.locator('.hero .backdrop').evaluate(node => globalThis.getComputedStyle(node).visibility), 'hidden')
  await page.keyboard.press('ArrowDown')
  await outlined('[data-row=continue] .tile')
  await page.keyboard.press('Enter')
  await outlined('.detail [data-key=play]')
  assert.equal(await page.locator('.detail .backdrop').evaluate(node => globalThis.getComputedStyle(node).visibility), 'hidden')
  await page.keyboard.press('ArrowRight')
  await outlined('.detail [data-key=party]')
  await page.keyboard.press('Escape')
  await outlined('[data-row=continue] [data-key="item:m"]')
  await page.keyboard.press('Escape')
  await outlined('nav [aria-current=page]')
})

await test('high contrast shields captions and reduced motion keeps the scrolled selection still', async t => {
  const page = await screen(t, { reducedMotion: 'reduce' })
  const viewer = user()
  viewer.profile.theme_id = 'high-contrast'
  const items = Array.from({ length: 6 }, (_, i) => movie({
    id: `m${i}`, title: `Film ${i}`, position_seconds: 45, duration_seconds: 180,
  }))
  await respond(page, 'home', home({ continue_watching: items }))
  await withSession(page, 'browser', viewer)
  await page.locator('.contrast [data-key=play]:focus').waitFor()
  await page.keyboard.press('ArrowDown')
  for (let i = 1; i < items.length; i++) await page.keyboard.press('ArrowRight')
  const tile = page.locator('[data-row=continue] [data-key="item:m5"]:focus')
  const state = await tile.evaluate(node => {
    const style = globalThis.getComputedStyle(node)
    const shade = globalThis.getComputedStyle(node, '::after')
    const box = node.getBoundingClientRect()
    const rail = node.parentElement.getBoundingClientRect()
    return {
      transform: style.transform, duration: style.transitionDuration,
      visible: box.left >= rail.left && box.right <= rail.right,
      background: shade.backgroundColor,
      covered: ['b', 'small'].every(selector =>
        node.querySelector(selector).getBoundingClientRect().top >= box.bottom - parseFloat(shade.height)),
    }
  })
  assert.deepEqual(state, {
    transform: 'none', duration: '0s', visible: true, background: 'rgb(0, 0, 0)', covered: true,
  })
})
