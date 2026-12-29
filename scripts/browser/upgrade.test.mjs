import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player } from './playback.mjs'

for (const [platform, code] of [['webos', 461], ['tizen', 10009]]) {
  await test(`${platform} restores the session, plays local bundles and handles Back through menus`, async t => {
    const { page, log } = await player(t, 120, platform)
    const back = () => page.evaluate(keyCode => globalThis.document.dispatchEvent(
      new globalThis.KeyboardEvent('keydown', { keyCode })), code)
    await page.reload()
    await page.getByText('Resume', { exact: true }).waitFor()
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .4)
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await page.getByRole('dialog', { name: 'Speed' }).waitFor()
    await back()
    await page.locator('[data-row=settings] button:focus').waitFor()
    await back()
    await page.locator('[data-key=play]:focus').waitFor()
    assert.deepEqual(log.stops, [log.starts[0].reader])
    await page.locator('#viewer').click()
    await page.getByText(/^Mariner \d+\.\d+\.\d+ · /).waitFor()
    await back()
    await page.locator('#viewer:focus').waitFor()
  })
}
