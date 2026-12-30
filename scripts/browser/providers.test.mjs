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
  await page.getByText('es · SDH · Test · Night').waitFor()
  await page.keyboard.press('ArrowDown')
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
  await row.click()
  const route = await pending.promise
  await page.keyboard.press('Escape')
  const response = page.waitForResponse(`${item}/subtitles/preview`)
  await route.fulfill(preview)
  await (await response).finished()
  await page.getByText('Subtitles: en').and(page.locator(':focus')).waitFor()
  assert.equal(await page.locator('video track').evaluate(track => track.track.cues[0].text), 'Hello')
})
