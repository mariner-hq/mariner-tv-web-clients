import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pausedAt, player } from './playback.mjs'
import { respond } from './catalog.mjs'

await test('embedded subtitles discovered by a late probe become selectable without restarting the reader', async t => {
  const { page, item, log } = await player(t)
  let probes = 0
  let lists = 0
  await page.route(`${item}/technical-info`, route => route.fulfill({ json: {
    probe_state: ++probes === 1 ? 'pending' : 'ok', audio_tracks: [],
    subtitle_tracks: probes === 1 ? [] : [{ language: 'en', format: 'vtt' }],
  } }))
  await page.route(`${item}/subtitles`, route => route.fulfill({ json: ++lists === 1 ? [] : [
    { id: 'cc', format: 'vtt', language: 'en', servable: true },
  ] }))
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Subtitles: Off').click()
  await page.getByRole('button', { name: 'en', exact: true }).click()
  await page.getByText('Subtitles: en').waitFor()
  assert.equal(log.starts.length, 1)
  assert.equal(lists, 2)
  assert.equal(probes, 2)
})

await test('foreign audio leaves default subtitles off for matching audio', async t => {
  const { page, item } = await player(t)
  await respond(page, 'me/preferences', { preferences: [
    { key: 'subtitles.default_mode', value: 'foreign_audio' },
    { key: 'subtitles.preferred_language', value: 'en' },
  ] })
  await respond(page, 'items/m/technical-info', { audio_tracks: [{ language: 'eng' }] })
  await respond(page, 'items/m/subtitles', [
    { id: 'cc', format: 'vtt', language: 'en', is_default: true, servable: true },
  ])
  const info = page.waitForResponse(`${item}/technical-info`)
  await page.keyboard.press('Enter')
  await info
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Subtitles: Off').waitFor()
  assert.equal(await page.locator('video track').count(), 0)
})

await test('foreign audio uses preferred forced text and respects a manual Off selection', async t => {
  const { page } = await player(t)
  await respond(page, 'me/preferences', { preferences: [
    { key: 'subtitles.default_mode', value: 'foreign_audio' },
    { key: 'subtitles.preferred_language', value: 'en' },
    { key: 'subtitles.prefer_forced', value: true },
    { key: 'playback.default_volume', value: 42 },
  ] })
  await respond(page, 'items/m/technical-info', { audio_tracks: [{ language: 'ja' }] })
  await respond(page, 'items/m/subtitles', [
    { id: 'other', format: 'vtt', language: 'en', servable: true },
    { id: 'cc', format: 'srt', language: 'eng', forced: true, servable: true },
  ])
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Subtitles: eng · Forced').click()
  assert.equal(await page.locator('video').evaluate(video => video.volume), .42)
  await page.getByRole('button', { name: 'Off', exact: true }).click()
  await page.getByText('Subtitles: Off').waitFor()
  assert.equal(await page.locator('video track').count(), 0)
})

await test('burnable tracks start a new reader at the current position and Off drops the burn request', async t => {
  const { page, log, item } = await player(t)
  await respond(page, 'items/m/subtitles', [
    { id: 'bitmap', format: 'pgs', language: 'en', burnable: true, servable: false },
  ])
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Subtitles: Off').click()
  const start = page.waitForRequest(`${item}/hls?*`)
  await page.getByText('en · Burned in', { exact: true }).click()
  assert.match((await start).url(), /subtitle_track_id=bitmap/)
  await page.waitForFunction(() => globalThis.document.querySelector('video').readyState >= 3)
  assert.equal(await page.locator('video').evaluate(video => video.paused), true)
  assert.ok(log.starts[1].start_seconds >= 45)
  assert.deepEqual(log.stops, [log.starts[0].reader])
  await page.getByText('Subtitles: en · Burned in').click()
  const stop = page.waitForRequest(`${item}/hls?*`)
  await page.getByRole('button', { name: 'Off', exact: true }).click()
  assert.doesNotMatch((await stop).url(), /subtitle_track_id/)
  await page.getByText('Subtitles: Off').waitFor()
  await page.waitForFunction(() => globalThis.document.querySelector('video').readyState >= 3)
  await page.getByText('Play', { exact: true }).click()
  await page.getByText('Pause', { exact: true }).waitFor()
})

async function pausedPlayer(t) {
  const { page, item } = await player(t)
  await respond(page, 'items/m/subtitles', [
    { id: 'bitmap', format: 'hdmv_pgs_subtitle', title: 'Bitmap', servable: false },
    { id: 'cc', format: 'ass', title: 'English', hearing_impaired: true, servable: true },
    { id: 'es', format: 'srt', language: 'es', forced: true, servable: true },
  ])
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Subtitles: Off').click()
  const picker = page.getByRole('dialog', { name: 'Subtitles' })
  await picker.getByText('Off', { exact: true }).waitFor()
  return { page, picker, item }
}

await test('subtitle size previews locally; Back restores focus and tracks can be turned off', async t => {
  const { page, picker } = await pausedPlayer(t)
  assert.equal(await picker.getByText('Bitmap').count(), 0)
  assert.equal(await picker.locator(':focus').textContent(), 'Off')
  const preview = picker.getByText('Subtitle preview')
  const font = () => preview.evaluate(node => parseFloat(globalThis.getComputedStyle(node).fontSize))
  const normal = await font()
  await picker.getByText('Large').click()
  assert.ok(await font() > normal)
  await page.keyboard.press('Escape')
  await page.getByText('Subtitles: Off').and(page.locator(':focus')).waitFor()
  await page.keyboard.press('Enter')
  await picker.getByRole('button', { name: 'Large', pressed: true }).waitFor()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => globalThis.document.querySelector('video').textTracks[0]?.mode === 'showing')
  await page.getByText('Subtitles: English · SDH').click()
  assert.equal(await picker.locator(':focus').textContent(), 'English · SDH')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await page.getByText('Subtitles: Off').waitFor()
  assert.equal(await page.locator('video track').count(), 0)
})

await test('subtitle timing adjusts the original cue without another stream or subtitle request', async t => {
  const { page, picker, item } = await pausedPlayer(t)
  const requests = []
  page.on('request', request => {
    if (request.url().startsWith(`${item}/`)) requests.push(request.url())
  })
  await picker.getByText('English · SDH').click()
  const cueAt = seconds => page.waitForFunction(value => {
    const track = globalThis.document.querySelector('video track')?.track
    return track?.mode === 'showing' && track.cues[0]?.startTime === value
  }, seconds)
  await cueAt(0)
  await page.getByText('Subtitles: English · SDH').click()
  await picker.getByText('Yellow').click()
  await picker.getByText('+0.25').click()
  await cueAt(.25)
  await picker.getByText('+0.25').click()
  await cueAt(.5)
  await picker.getByText('0', { exact: true }).click()
  await cueAt(0)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('video').getAttribute('data-caption-style'), '2')
  assert.deepEqual(requests.filter(url => /\/hls\?|\/subtitles\//.test(url)), [`${item}/subtitles/cc`])
})

await test('retrying a failed seek retains subtitle selection, appearance and timing', async t => {
  const { page, picker, item } = await pausedPlayer(t)
  let downloads = 0
  await page.route(`${item}/subtitles/cc`, route => {
    downloads++
    return route.fulfill({ contentType: 'text/vtt', body: 'WEBVTT\n\n00:01:00.000 --> 00:01:04.000\nHello\n' })
  })
  await picker.getByText('Large').click()
  await picker.getByText('Yellow').click()
  await picker.getByText('+0.25').click()
  await picker.getByText('English · SDH').click()
  await page.waitForFunction(() => globalThis.document.querySelector('video track')?.track.mode === 'showing')
  await page.route(`${item}/hls?*`, route => route.fulfill({ status: 503 }), { times: 1 })
  await page.getByText('Skip intro').click()
  await page.locator('.hud button:focus').filter({ hasText: 'Try again' }).waitFor()
  await page.keyboard.press('Enter')
  await pausedAt(page, 60)
  await page.waitForFunction(() => globalThis.document.querySelector('video track')?.track.cues?.[0]?.startTime === .25)
  assert.equal(downloads, 1)
  await page.getByText('Subtitles: English · SDH').click()
  await picker.getByRole('button', { name: 'Large', pressed: true }).waitFor()
  await picker.getByRole('button', { name: 'Yellow', pressed: true }).waitFor()
  assert.equal(await picker.locator('output').textContent(), '0.25')
})

await test('a failed subtitle can be retried without restarting playback', async t => {
  const { page, picker, item } = await pausedPlayer(t)
  await page.route(`${item}/subtitles/es`, route => route.fulfill({
    contentType: 'text/vtt; charset=utf-8', body: 'WEBVTT\n\n00:00:45.000 --> 00:00:49.000\nHola\n',
  }))
  await page.route(`${item}/subtitles/es`, route => route.fulfill({ status: 500 }), { times: 1 })
  await picker.getByText('es · Forced').click()
  await page.getByText('Subtitles unavailable.').click()
  await picker.getByRole('button', { name: /Forced.*Try again/ }).click()
  await page.waitForFunction(() => globalThis.document.querySelector('video').textTracks[0]?.mode === 'showing')
  assert.equal(await page.locator('video track').getAttribute('srclang'), 'es')
})
