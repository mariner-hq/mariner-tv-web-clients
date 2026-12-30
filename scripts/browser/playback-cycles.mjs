import assert from 'node:assert/strict'
import { pausedAt, player } from './playback.mjs'

export async function playbackCycles(t, cycles, platform, sample) {
  const { page, log } = await player(t, 120, platform)
  await page.evaluate(() => {
    const urls = new Map()
    const { createObjectURL, revokeObjectURL } = globalThis.URL
    globalThis.URL.createObjectURL = source => {
      const url = createObjectURL(source)
      urls.set(url, source instanceof globalThis.MediaSource ? 'media' : source.type)
      return url
    }
    globalThis.URL.revokeObjectURL = url => {
      urls.delete(url)
      revokeObjectURL(url)
    }
    globalThis.playbackUrls = () => [...urls.values()].sort()
  })
  for (let cycle = 1; cycle <= cycles; cycle++) {
    await page.locator('[data-key=play]:focus').waitFor()
    await page.keyboard.press('Enter')
    await page.getByText('Pause', { exact: true }).click()
    await page.getByText('Subtitles: Off').click()
    await page.getByRole('button', { name: 'en', exact: true }).click()
    await page.waitForFunction(() => globalThis.document.querySelector('video track')?.track.mode === 'showing')
    await page.getByText('Skip intro').click()
    await pausedAt(page, 60)
    await page.waitForFunction(() => globalThis.document.querySelector('video track')?.track.mode === 'showing')
    assert.deepEqual(await page.evaluate(() => globalThis.playbackUrls()), ['media', 'text/vtt'])
    const stopped = page.waitForResponse(response => response.request().method() === 'DELETE' &&
      response.url().includes(log.starts.at(-1).reader))
    await page.keyboard.press('Escape')
    await stopped
    await page.locator('[data-key=play]:focus').waitFor()
    assert.equal(await page.locator('video').count(), 0)
    assert.deepEqual(await page.evaluate(() => globalThis.playbackUrls()), [])
    assert.deepEqual([...log.stops].sort(), log.starts.map(entry => entry.reader).sort())
    if (sample) await sample(page, cycle)
  }
  assert.equal(new Set(log.starts.map(entry => entry.reader)).size, cycles * 2)
  assert.equal(await page.locator('script[src="hls.js"]').count(), 1)
}
