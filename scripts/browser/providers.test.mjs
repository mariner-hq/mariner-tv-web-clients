import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player, pausedAt } from './playback.mjs'
import { respond } from './catalog.mjs'

const candidate = () => ({ provider: 'Test', provider_file_id: '42', language: 'es',
  hearing_impaired: true, forced: false, release_name: 'Night' })
const preview = { contentType: 'text/vtt', body: 'WEBVTT\n\n00:01:00.000 --> 00:01:03.000\nHola\n' }

async function picker(t, empty = false) {
  const { page, item, log } = await player(t)
  if (empty) await respond(page, 'items/m/subtitles', [])
  const requests = []
  page.on('request', request => {
    if (request.url().startsWith(`${item}/subtitles/`)) requests.push(request.url().split('/').pop())
  })
  await respond(page, 'items/m/subtitles/search', [{ ...candidate(), extra: 'ignored' }])
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Subtitles: Off').click()
  return { page, item, log, requests, search: page.getByText('Find subtitles for this playback only') }
}

await test('a provider preview stays selected when newly probed tracks appear ahead of it', async t => {
  const { page, item } = await player(t)
  const pending = Promise.withResolvers()
  await page.route(`${item}/technical-info`, route => { pending.resolve(route) })
  await page.route(`${item}/technical-info`, route => route.fulfill({ json: {
    probe_state: 'pending', audio_tracks: [],
  } }), { times: 1 })
  await page.route(`${item}/subtitles`, route => route.fulfill({ json: [] }), { times: 1 })
  await respond(page, 'items/m/subtitles/search', [candidate()])
  await page.route(`${item}/subtitles/preview`, route => route.fulfill(preview))
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Subtitles: Off').click()
  await page.getByText('Find subtitles for this playback only').click()
  await page.getByRole('button', { name: /Night/ }).click()
  await page.getByText('Subtitles: es · Night · SDH').click()
  await (await pending.promise).fulfill({ json: {
    probe_state: 'ok', audio_tracks: [], subtitle_tracks: [{ language: 'en', format: 'vtt' }],
  } })
  await page.getByRole('button', { name: 'en', exact: true }).waitFor()
  await page.getByRole('button', { name: 'es · Night · SDH', pressed: true }).waitFor()
  assert.equal(await page.locator('video track').getAttribute('srclang'), 'es')
})

await test('remote preview on a title with no tracks follows seeks without storing subtitles', async t => {
  const { page, item, log, requests } = await picker(t, true)
  await page.route(`${item}/subtitles/preview`, route => {
    assert.equal(route.request().method(), 'POST')
    assert.equal(route.request().headers().authorization, 'Bearer test-token')
    assert.deepEqual(route.request().postDataJSON(), candidate())
    return route.fulfill(preview)
  })
  assert.deepEqual(requests, [])
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'es · SDH · Test · Night' }).and(page.locator(':focus')).waitFor()
  await page.keyboard.press('Enter')
  await page.getByText('Subtitles: es · Night · SDH').and(page.locator(':focus')).waitFor()
  await page.getByText('Skip intro').click()
  await pausedAt(page, 60)
  await page.waitForFunction(() => {
    const cue = globalThis.document.querySelector('video track')?.track.cues?.[0]
    return cue?.text === 'Hola' && cue.startTime === 0
  })
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 60])
  assert.deepEqual(requests, ['search', 'preview'])
})

await test('disabled search, invalid previews and Back preserve the original subtitle', async t => {
  const { page, item, search } = await picker(t)
  await page.getByRole('button', { name: 'en', exact: true }).click()
  await page.getByText('Subtitles: en').click()
  await page.route(`${item}/subtitles/search`, route => route.fulfill({ status: 422 }), { times: 1 })
  await search.click()
  await page.getByText('Unavailable', { exact: true }).waitFor()
  await search.click()
  const row = page.getByText('es · SDH · Test · Night')
  await page.route(`${item}/subtitles/preview`, route => route.fulfill({ contentType: 'text/html', body: 'oops' }))
  await row.click()
  await page.getByText('Subtitles unavailable. Try again').waitFor()
  const pending = Promise.withResolvers()
  await page.route(`${item}/subtitles/preview`, route => { pending.resolve(route) })
  await page.getByRole('button', { name: /Night/ }).and(page.locator(':focus')).getByRole('status').waitFor()
  await page.keyboard.press('Enter')
  const route = await pending.promise
  await page.keyboard.press('Escape')
  const response = page.waitForResponse(`${item}/subtitles/preview`)
  await route.fulfill(preview)
  await (await response).finished()
  await page.getByText('Subtitles: en').and(page.locator(':focus')).waitFor()
  assert.equal(await page.locator('video track').evaluate(track => track.track.cues[0].text), 'Hello')
})

await test('large subtitle searches page locally and retry the focused preview', async t => {
  const { page, item, search, requests } = await picker(t)
  const rows = Array.from({ length: 1001 }, (_, i) => ({
    ...candidate(), provider_file_id: String(i), release_name: `Release ${i + 1}`,
  }))
  await respond(page, 'items/m/subtitles/search', rows)
  await page.route(`${item}/subtitles/search`, route => route.fulfill({ status: 503 }), { times: 1 })
  const focused = name => page.getByRole('button', { name }).and(page.locator(':focus')).waitFor()
  const results = page.getByRole('button', { name: /Test · Release/ })
  await search.click()
  const retry = name => page.getByRole('button', { name }).and(page.locator(':focus'))
    .getByRole('status').filter({ hasText: 'Try again' }).waitFor()
  await retry(/Find subtitles/)
  await page.keyboard.press('Enter')
  await focused(/Release 1$/)
  assert.equal(await results.count(), 8)
  await page.keyboard.press('ArrowRight')
  await focused(/Release 9$/)
  await page.keyboard.press('ArrowUp')
  await focused('Previous page')
  await page.keyboard.press('Enter')
  await focused(/Release 1$/)
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown')
  await focused('Next page')
  await page.keyboard.press('Enter')
  await focused(/Release 9$/)
  await page.keyboard.press('End')
  await focused(/Release 1001$/)
  await page.getByText('1001–1001 / 1001').waitFor()
  assert.equal(await results.count(), 1)
  assert.equal(await page.getByRole('button', { name: 'Next page' }).count(), 0)
  const bodies = []
  await page.route(`${item}/subtitles/preview`, route => {
    bodies.push(route.request().postDataJSON())
    return route.fulfill(bodies.length === 1 ? { status: 503 } : preview)
  })
  await page.keyboard.press('Enter')
  await retry(/Release 1001/)
  await page.keyboard.press('Enter')
  await focused(/Subtitles: es · Release 1001/)
  assert.deepEqual(bodies, [rows[1000], rows[1000]])
  assert.deepEqual(requests, ['search', 'search', 'preview', 'preview'])
})

await test('a delayed subtitle search leaves focus on the saved track controls', async t => {
  const { page, item, search } = await picker(t)
  const pending = Promise.withResolvers()
  await page.route(`${item}/subtitles/search`, route => { pending.resolve(route) })
  await search.click()
  const route = await pending.promise
  await page.keyboard.press('ArrowUp')
  await route.fulfill({ json: [candidate()] })
  await page.getByText('es · SDH · Test · Night').waitFor()
  await page.getByRole('button', { name: 'en', exact: true }).and(page.locator(':focus')).waitFor()
})
