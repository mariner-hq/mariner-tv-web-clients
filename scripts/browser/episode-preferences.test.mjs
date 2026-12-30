import assert from 'node:assert/strict'
import { test } from 'node:test'
import { URL } from 'node:url'
import { respond } from './catalog.mjs'
import { nextEpisode, player } from './playback.mjs'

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
