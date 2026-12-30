import assert from 'node:assert/strict'
import { test } from 'node:test'
import { URL } from 'node:url'
import { respond } from './catalog.mjs'
import { nextEpisode, player } from './playback.mjs'

for (const mode of ['ask', 'restart']) {
  await test(`Home Play respects ${mode} when another device has saved unseen progress`, async t => {
    const { page } = await player(t)
    await nextEpisode(page)
    await respond(page, 'me/preferences', { preferences: [{ key: 'playback.resume_behaviour', value: mode }] })
    const settings = page.waitForResponse('**/me/preferences')
    await page.reload()
    await settings
    await page.locator('[data-key=play]:focus').waitFor()
    for (const key of ['ArrowDown', 'ArrowRight', 'ArrowUp']) await page.keyboard.press(key)
    await page.locator('[data-key=play]:focus').filter({ hasText: /^Play$/ }).waitFor()
    const started = page.waitForRequest('**/items/n/hls?*')
    await page.keyboard.press('Enter')
    if (mode === 'ask') {
      await page.locator('.finish button:focus').filter({ hasText: 'Resume · 0:12' }).waitFor()
      await page.keyboard.press('Enter')
    }
    assert.equal(new URL((await started).url()).searchParams.get('start_seconds'), mode === 'ask' ? '12' : '0')
  })
}

async function ask(t) {
  const { page } = await player(t)
  await nextEpisode(page)
  await respond(page, 'me/preferences', { preferences: [{ key: 'playback.resume_behaviour', value: 'ask' }] })
  const settings = page.waitForResponse('**/me/preferences')
  await page.keyboard.press('Enter')
  await settings
  await page.getByText('Pause', { exact: true }).waitFor()
  return page
}

for (const restart of [false, true]) {
  await test(`Ask waits for an explicit ${restart ? 'restart' : 'resume'} before starting the next episode`, async t => {
    const page = await ask(t)
    const calls = []
    page.on('request', request => {
      if (request.url().includes('/items/n/hls?')) calls.push(new URL(request.url()).searchParams.get('start_seconds'))
    })
    await page.getByText('Next episode').click()
    await page.locator('.finish button:focus').filter({ hasText: 'Resume · 0:12' }).waitFor()
    assert.deepEqual(calls, [])
    if (restart) await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    await page.getByText('Pause', { exact: true }).waitFor()
    assert.deepEqual(calls, [restart ? '0' : '12'])
  })
}

await test('Back from Ask leaves the next episode’s active writer untouched', async t => {
  const page = await ask(t)
  const methods = []
  await page.route('**/items/n/playback-sync', route => {
    methods.push(route.request().method())
    return route.fulfill({ json: { viewer_id: 'viewer', version: 1, revision: 1, transport_read_only: true,
      outcome: 'current', state: { position_seconds: 18, duration_seconds: 120, completed: false } } })
  })
  await page.getByText('Next episode').click()
  await page.getByText('Resume · 0:18').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  assert.deepEqual(methods, ['GET'])
})

await test('Ask lets the viewer retry a progress lookup and skips the prompt for a fresh episode', async t => {
  const page = await ask(t)
  await page.route('**/items/n/playback-state', route => route.fulfill({ status: 404 }))
  await page.route('**/items/n/playback-state', route => route.fulfill({ status: 503 }), { times: 1 })
  await page.getByText('Next episode').click()
  await page.locator('.finish button:focus').filter({ hasText: 'Try again' }).waitFor()
  const started = page.waitForRequest('**/items/n/hls?*')
  await page.keyboard.press('Enter')
  assert.equal(new URL((await started).url()).searchParams.get('start_seconds'), '0')
})

for (const autoplay of [false, true]) {
  await test(`${autoplay ? 'autoplay' : 'Next episode'} respects Start over for a partially watched episode`, async t => {
    const { page } = await player(t, 50)
    await nextEpisode(page)
    await respond(page, 'me/preferences', { preferences: [
      { key: 'playback.resume_behaviour', value: 'restart' },
      { key: 'playback.autoplay_next', value: autoplay },
      { key: 'playback.next_up_wait', value: 0 },
    ] })
    const settings = page.waitForResponse('**/me/preferences')
    await page.keyboard.press('Enter')
    await settings
    await page.getByText('Pause', { exact: true }).waitFor()
    const started = page.waitForRequest('**/items/n/hls?*')
    if (autoplay) await page.locator('video').evaluate(video => { video.currentTime = 4.7 })
    else await page.getByText('Next episode').click()
    assert.equal(new URL((await started).url()).searchParams.get('start_seconds'), '0')
    await page.getByRole('heading', { name: 'Night Sky', exact: true }).waitFor()
  })
}
