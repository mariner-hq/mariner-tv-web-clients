import assert from 'node:assert/strict'
import { test } from 'node:test'
import { server } from './fixtures.mjs'
import { player } from './playback.mjs'

async function paused(page) {
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  await page.keyboard.press('Space')
  await page.getByText('Play', { exact: true }).waitFor()
}

await test('transport and settings stay inside the TV safe area with named controls', async t => {
  const { page } = await player(t)
  await paused(page)
  for (const name of ['Play', 'Rewind 10 seconds', 'Forward 10 seconds', 'Next episode', 'Stop']) {
    await page.getByRole('button', { name, exact: true }).waitFor()
  }
  await page.getByText('Subtitles: Off').waitFor()
  for (const [width, height] of [[1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width, height })
    const buttons = page.locator('.hud button')
    const safe = await buttons.evaluateAll(nodes => nodes.every(node => {
      const box = node.getBoundingClientRect()
      return box.left >= globalThis.innerWidth * .05 && box.right <= globalThis.innerWidth * .95 &&
        box.top >= globalThis.innerHeight * .05 && box.bottom <= globalThis.innerHeight * .95
    }))
    assert.ok(safe, `${width}x${height}`)
  }
})

await test('speed changes leave playback paused and Back restores the settings trigger', async t => {
  const { page, log } = await player(t)
  await paused(page)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  const focused = page.getByRole('dialog').locator('button:focus')
  assert.equal(await focused.textContent(), '1×')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('.hud button:focus').innerText(), 'Speed: 1.25×')
  assert.deepEqual(await page.locator('video').evaluate(video => [video.paused, video.playbackRate]), [true, 1.25])
  await page.keyboard.press('Enter')
  assert.equal(await focused.textContent(), '1.25×')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.hud button:focus').innerText(), 'Speed: 1.25×')
  assert.equal(log.starts.length, 1)
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
})

await test('only parsed qualities are offered; manual and adaptive switching reuse the reader', async t => {
  const { page, log } = await player(t)
  await page.route(`${server}/api/v1/hls/*/master.m3u8`, route => route.fulfill({
    body: '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=200000,RESOLUTION=160x90\nlow/playlist.m3u8\n' +
      '#EXT-X-STREAM-INF:BANDWIDTH=400000,RESOLUTION=160x90\nhigh/playlist.m3u8\n',
  }))
  await paused(page)
  await page.getByRole('button', { name: /^Quality: Auto/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Quality' })
  assert.deepEqual(await dialog.locator('[aria-pressed]').allTextContents(), ['Auto', '90p · 400 kb/s', '90p · 200 kb/s'])
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('.hud button:focus').innerText(), 'Quality: 90p · 400 kb/s')
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: /^Quality: Auto/ }).waitFor()
  assert.equal(await page.locator('video').evaluate(video => video.paused), true)
  assert.equal(log.starts.length, 1)
  await page.keyboard.press('Escape')
})

await test('quiet HUD keeps Skip intro visible and Up wakes the timeline', async t => {
  const { page } = await player(t)
  await paused(page)
  await page.getByText('Speed: 1×').click()
  await page.getByRole('button', { name: '0.5×', exact: true }).click()
  await page.keyboard.press('Space')
  await page.locator('.quiet .intro:focus').waitFor()
  assert.equal(await page.getByText('Speed: 0.5×').isVisible(), false)
  await page.keyboard.press('ArrowUp')
  await page.locator('.timeline input:focus').waitFor()
  await page.keyboard.press('ArrowDown')
  await page.locator('[data-row=controls] button:focus').waitFor()
  await page.keyboard.press('Escape')
})

await test('a new playlist drops unavailable quality choices after a far seek', async t => {
  const { page, log } = await player(t)
  await page.route(`${server}/api/v1/hls/session-1/master.m3u8`, route => route.fulfill({
    body: '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=400000\nhigh/playlist.m3u8\n',
  }))
  await paused(page)
  await page.getByRole('button', { name: /^Quality: Auto/ }).click()
  await page.getByText('400 kb/s', { exact: true }).click()
  await page.getByText('Skip intro').click()
  await page.getByText('Pause', { exact: true }).waitFor()
  await page.getByRole('button', { name: /^Quality: Auto/ }).click()
  const choices = page.getByRole('dialog').locator('[aria-pressed]')
  assert.deepEqual(await choices.allTextContents(), ['Auto', '90p · 200 kb/s'])
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 60])
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
})
