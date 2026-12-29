import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player } from './playback.mjs'

await test('Tizen adapter registers media keys, tolerates unavailable keys and exits only at the root', async t => {
  const { page } = await player(t, 120, 'tizen')
  await page.evaluate(() => {
    const calls = globalThis.calls = []
    globalThis.tizen = {
      tvinputdevice: {
        registerKey(key) {
          if (key === 'MediaRewind') throw Error('Unsupported')
          calls.push(key)
        },
        unregisterKey(key) { calls.push(`-${key}`) },
      },
      application: { getCurrentApplication: () => ({ exit: () => calls.push('exit') }) },
    }
  })
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  const press = code => page.evaluate(keyCode => globalThis.document.dispatchEvent(
    new globalThis.KeyboardEvent('keydown', { keyCode })), code)
  await press(19)
  await page.getByText('Play', { exact: true }).waitFor()
  await press(10009)
  await page.locator('[data-key=play]:focus').waitFor()
  const calls = await page.evaluate(() => globalThis.calls)
  assert.ok(calls.includes('MediaPause') && calls.includes('MediaFastForward') && calls.includes('-MediaPause'))
  assert.ok(!calls.includes('exit'))
  await press(10009)
  await page.locator('#cancel-exit:focus').waitFor()
  assert.ok(!(await page.evaluate(() => globalThis.calls)).includes('exit'))
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  assert.equal(await page.evaluate(() => globalThis.calls.at(-1)), 'exit')
})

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
