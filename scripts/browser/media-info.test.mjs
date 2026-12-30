import assert from 'node:assert/strict'
import { URL } from 'node:url'
import { test } from 'node:test'
import { movie, respond } from './catalog.mjs'
import { player } from './playback.mjs'

function info(enabled) {
  return {
    hls_audio_selection: enabled,
    summary: { container: 'mkv', resolution_width: 3840, resolution_height: 2160, video_codec: 'hevc' },
    source_hdr: true,
    audio_tracks: [
      { track_index: 2, language: 'ja', codec: 'aac', channels: 2 },
      { track_index: 7, language: 'es', codec: 'ac3', channels: 6 },
    ],
  }
}

await test('media details load on demand, Back restores focus and older servers hide audio selection', async t => {
  const { page, item } = await player(t)
  let reads = 0
  await respond(page, 'items/m', movie())
  await page.route(`${item}/technical-info`, route => {
    reads++
    return route.fulfill({ json: info(undefined) })
  })
  await page.getByText('Details', { exact: true }).click()
  await page.locator('[data-key=info]').focus()
  assert.equal(reads, 0)
  await page.keyboard.press('Enter')
  await page.getByText(/3840 × 2160 · HEVC · HDR/).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-key=info]:focus').waitFor()
  await page.locator('[data-key=play]').click()
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.equal(reads, 1)
  assert.equal(await page.getByText(/^Audio:/).count(), 0)
})

await test('alternate audio sends the absolute stream index and survives an unbuffered seek', async t => {
  const { page, item, log } = await player(t)
  await respond(page, 'items/m/technical-info', info(true))
  const indexes = []
  page.on('request', request => {
    if (request.url().startsWith(`${item}/hls?`)) indexes.push(new URL(request.url()).searchParams.get('audio_track_index'))
  })
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  await page.getByText('Audio: ja').click()
  const switched = page.waitForRequest(/session-2\/master/)
  await page.getByText('2 · es · AC3 · 6 ch').click()
  await switched
  await page.waitForFunction(() => globalThis.document.querySelector('video').currentTime > 0)
  const sought = page.waitForRequest(/session-3\/master/)
  await page.getByRole('button', { name: 'Forward 10 seconds' }).click()
  await sought
  assert.deepEqual(indexes, [null, '7', '7'])
  assert.ok(log.starts[1].start_seconds >= 45)
})

await test('switching audio while paused waits for explicit Play', async t => {
  const { page } = await player(t)
  await respond(page, 'items/m/technical-info', info(true))
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Audio: ja').click()
  const switched = page.waitForRequest(/session-2\/master/)
  await page.getByText('2 · es · AC3 · 6 ch').click()
  await switched
  await page.waitForFunction(() => globalThis.document.querySelector('video').readyState >= 3)
  assert.equal(await page.locator('video').evaluate(video => video.paused), true)
  await page.keyboard.press('Space')
  await page.getByText('Pause', { exact: true }).waitFor()
})

await test('foreign audio subtitles turn off for an untagged alternate track', async t => {
  const { page } = await player(t)
  await respond(page, 'me/preferences', { preferences: [
    { key: 'subtitles.default_mode', value: 'foreign_audio' },
    { key: 'subtitles.preferred_language', value: 'en' },
  ] })
  await respond(page, 'items/m/technical-info', {
    hls_audio_selection: true, audio_tracks: [{ track_index: 2, language: 'ja' }, { track_index: 7, codec: 'aac' }],
  })
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Subtitles: en').waitFor()
  await page.getByText('Audio: ja').click()
  await page.getByText('2 · AAC').click()
  await page.getByText('Subtitles: Off').waitFor()
  assert.equal(await page.locator('video track').count(), 0)
})

await test('scrub previews use authenticated local sprites and never follow a manifest URL', async t => {
  const { page, item } = await player(t)
  await respond(page, 'items/m/trickplay', {
    thumb_width: 160, thumb_height: 90, tile_columns: 2, tile_rows: 1, sprite_url: 'https://invalid.example/',
    frames: [{ t: 0, x: 0, y: 0 }, { t: 45, x: 160, y: 0 }],
  })
  await page.route(`${item}/trickplay/sprite.jpg`, route => {
    assert.equal(route.request().headers().authorization, 'Bearer test-token')
    return route.fulfill({ contentType: 'image/jpeg', body: 'sprite' })
  })
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  await page.keyboard.press('ArrowUp')
  await page.locator('.seek-frame').waitFor()
  assert.match(await page.locator('.seek-frame').getAttribute('style'), /-12rem/)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.seek-frame').count(), 0)
})
