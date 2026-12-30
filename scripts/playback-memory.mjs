import assert from 'node:assert/strict'
import { test } from 'node:test'
import { playbackCycles } from './browser/playback-cycles.mjs'
import { root, setup, timeline } from './browser/party.mjs'

function sampler(t, platform) {
  let session
  return async (page, cycle) => {
    if (cycle % 10) return
    session ??= await page.context().newCDPSession(page)
    await session.send('HeapProfiler.collectGarbage')
    const { usedSize, backingStorageSize } = await session.send('Runtime.getHeapUsage')
    const counts = await session.send('Memory.getDOMCounters')
    t.diagnostic(JSON.stringify({ platform, cycle, ...counts, usedSize, backingStorageSize }))
  }
}

for (const platform of ['webos', 'tizen']) {
  await test(`${platform} playback retention after returning Home`, async t => {
    await playbackCycles(t, 100, platform, sampler(t, platform))
  })

  await test(`${platform} Watch Together retention after leaving a live room`, async t => {
    const { page, detail, log } = await setup(t, platform)
    detail.state = 'live'
    detail.transport = timeline(false, 42)
    const sample = sampler(t, platform)
    for (let cycle = 1; cycle <= 100; cycle++) {
      await page.evaluate(() => { globalThis.cancelled = false })
      await page.locator('#watch-party').click()
      await page.getByRole('button', { name: /Join .*Alex/ }).click()
      await page.waitForFunction(() => globalThis.document.querySelector('video')?.readyState >= 2)
      await page.getByRole('button', { name: 'Chat' }).click()
      const input = page.getByRole('textbox')
      assert.equal(await input.inputValue(), '')
      await input.fill('Unsent message')
      await page.keyboard.press('Escape')
      const left = page.waitForResponse(`${root}/group/leave`)
      await page.keyboard.press('Escape')
      await left
      await page.locator('#watch-party:focus').waitFor()
      assert.equal(await page.evaluate(() => globalThis.cancelled), true)
      assert.equal(await page.locator('video, dialog').count(), 0)
      await sample(page, cycle)
    }
    assert.deepEqual(log, { starts: [], stops: [], saves: [] })
  })
}
