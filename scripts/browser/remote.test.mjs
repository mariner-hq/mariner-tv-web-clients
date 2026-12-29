import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, packaged } from './fixtures.mjs'

await test('packaged entry points handle arrows, Select and platform Back', async t => {
  const page = await screen(t)
  for (const [platform, code] of [['browser', 27], ['webos', 461], ['tizen', 10009]]) {
    await page.goto(packaged(platform))
    await page.keyboard.press('ArrowDown')
    assert.equal(await page.locator(':focus').textContent(), 'Connect a device')
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown')
    assert.equal(await page.locator(':focus').textContent(), 'Sign in')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    await page.getByText('Back', { exact: true }).waitFor()
    await page.evaluate(keyCode => globalThis.document.dispatchEvent(
      new globalThis.KeyboardEvent('keydown', { keyCode })), code)
    await page.getByLabel('Server address').waitFor()
  }
})
