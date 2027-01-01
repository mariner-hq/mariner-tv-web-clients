import assert from 'node:assert/strict'
import { test } from 'node:test'
import { URL } from 'node:url'
import { home, respond } from './catalog.mjs'
import { screen, server, withSession } from './fixtures.mjs'
import { finish, pausedAt, player } from './playback.mjs'

await test('preferred audio controls automatic captions; failed switch restores the paused track once', async t => {
  const { page, item } = await player(t)
  await respond(page, 'me/preferences', { preferences: [
    { key: 'subtitles.default_mode', value: 'foreign_audio' }, { key: 'subtitles.preferred_language', value: 'en' },
  ] })
  await respond(page, 'items/m/technical-info', { hls_audio_selection: true, preferred_audio_index: 7, audio_tracks: [
    { track_index: 2, language: 'ja', commentary: true, title: 'Director' },
    { track_index: 7, language: 'en', visual_impaired: true },
  ] })
  const tracks = []
  await page.route(`${item}/hls?*`, route => {
    const index = new URL(route.request().url()).searchParams.get('audio_track_index')
    tracks.push(index)
    return index === '2' ? route.fulfill({ status: 422 }) : route.fallback()
  })
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor()
  await page.getByText('Subtitles: Off').waitFor()
  const at = 45 + await page.locator('video').evaluate(video => video.currentTime)
  await pausedAt(page, at)
  await page.getByText('Audio: en').click()
  await page.getByText(/Audio description/).waitFor()
  await page.getByText(/Director · Commentary/).click()
  await page.getByText(/Previous track restored/).waitFor()
  await pausedAt(page, at)
  await page.getByText('Audio: en').waitFor()
  await page.getByText('Subtitles: Off').waitFor()
  assert.deepEqual(tracks, ['7', '2', '7'])
})

await test('profile offers only advertised threshold ranges and persists preferred audio independently', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  const pref = (key, value, min, max) => ({ key: `playback.${key}`, value, min, max, source: 'default', hidden: false })
  await respond(page, 'me/preferences', { preferences: [
    pref('save_percent', 5, 0, 5), pref('completion_percent', 95, 95, 99), pref('preferred_audio_language', ''),
  ] })
  const key = 'playback.preferred_audio_language'
  await page.route(`${server}/api/v1/me/preferences/${key}`, route => {
    assert.deepEqual(route.request().postDataJSON(), { value: 'de' })
    return route.fulfill({ json: { key, source: 'profile', applied: true, value: 'de' } })
  })
  await withSession(page)
  await page.locator('#viewer').click()
  await page.getByLabel('Start saving progress at +').click()
  await page.getByLabel('Mark as watched at −').click()
  await page.getByText('No preference', { exact: true }).click()
  await page.getByText('Deutsch', { exact: true }).click()
  await page.getByLabel('Save: Preferred audio language').click()
  await page.locator(`[data-row="${key}"]`).getByText('Saved').waitFor()
  assert.deepEqual(await page.locator('output').allTextContents(), ['0%', '99%', 'Deutsch'])
})

await test('a late clock sample and pause cannot overwrite a natural end', async t => {
  const { page, log } = await finish(t, false)
  await page.locator('video').evaluate(async video => {
    if (!video.ended) await new Promise(resolve => video.addEventListener('ended', resolve, { once: true }))
    video.currentTime = 1
    video.dispatchEvent(new globalThis.Event('timeupdate'))
    video.dispatchEvent(new globalThis.Event('pause'))
  })
  await page.keyboard.press('Escape')
  await page.locator('#viewer').waitFor()
  assert.equal(log.saves.at(-1).position_seconds, 50)
})
