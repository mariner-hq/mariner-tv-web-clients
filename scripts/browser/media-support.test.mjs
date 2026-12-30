import assert from 'node:assert/strict'
import { test } from 'node:test'
import { packaged, screen } from './fixtures.mjs'
import { player } from './playback.mjs'

for (const platform of ['webos', 'tizen']) {
  await test(`${platform}: Device information reports only advertised MSE codecs`, async t => {
    const page = await screen(t)
    await page.goto(packaged(platform))
    await page.evaluate(() => {
      globalThis.MediaSource.isTypeSupported = type => {
        if (type.includes('hvc1')) throw Error('Unsupported codec')
        return type.includes('avc1') || type.includes('ec-3')
      }
    })
    await page.getByText('Device information').click()
    await page.getByText('H.264 · AAC · E-AC-3', { exact: true }).waitFor()
    const back = page.locator('#back:focus')
    const box = await back.boundingBox()
    assert.ok(box.y + box.height <= 720 * .95)
    await page.keyboard.press('Escape')
    await page.locator('#address:focus').waitFor()
  })
}

for (const failure of ['missing', 'throws', 'audio only']) {
  await test(`MSE ${failure}: no playback launch, HLS reader or progress on unsupported TV`, async t => {
    const { page, log } = await player(t)
    await page.evaluate(mode => {
      if (mode === 'missing') globalThis.MediaSource = undefined
      else globalThis.MediaSource.isTypeSupported = type => {
        if (mode === 'throws') throw Error('Unavailable')
        return type.startsWith('audio/')
      }
    }, failure)
    const writes = []
    page.on('request', request => { if (request.method() !== 'GET') writes.push(request.method()) })
    await page.keyboard.press('Enter')
    await page.getByRole('alert').getByText(/Try another device/).waitFor()
    await page.locator('main button:focus').filter({ hasText: 'Back' }).waitFor()
    await page.keyboard.press('Enter')
    await page.locator('[data-key=play]:focus').waitFor()
    assert.deepEqual(writes, [])
    assert.deepEqual(log, { starts: [], stops: [], saves: [] })
  })
}
