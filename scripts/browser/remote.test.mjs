import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

await test('packaged entry points handle arrows, Select and platform Back', async t => {
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  for (const [platform, code] of [['browser', 27], ['webos', 461], ['tizen', 10009]]) {
    const page = await browser.newPage()
    await page.goto(`file://${resolve(`dist/${platform}/index.html`)}`)
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.locator(':focus').textContent(), 'Reload')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Enter')
    await page.getByText('Back', { exact: true }).waitFor()
    await page.evaluate(keyCode => globalThis.document.dispatchEvent(
      new globalThis.KeyboardEvent('keydown', { keyCode })), code)
    await page.getByText('Device information').waitFor()
    await page.close()
  }
})
