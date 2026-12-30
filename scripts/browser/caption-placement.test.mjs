import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player } from './playback.mjs'

await test('automatic cues clear the controls and return to normal without moving authored cues', async t => {
  const { page, item } = await player(t)
  let requests = 0
  await page.route(`${item}/subtitles/cc`, route => {
    requests++
    return route.fulfill({ contentType: 'text/vtt', body: `WEBVTT

00:00:45.000 --> 00:00:50.000
Conversation

00:00:45.000 --> 00:00:50.000 line:10%
Sign
` })
  })
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Subtitles: Off').click()
  await page.getByRole('button', { name: 'en', exact: true }).click()
  await page.waitForFunction(() => globalThis.document.querySelector('track')?.track.activeCues?.length === 2)
  const lines = () => page.locator('track').evaluate(node => Array.from(node.track.activeCues, cue => cue.line))
  const raised = await lines()
  assert.ok(raised[0] > 0 && raised[0] < 60)
  assert.equal(raised[1], 10)
  await page.clock.install()
  await page.getByText('Play', { exact: true }).click()
  await page.getByText('Pause', { exact: true }).waitFor()
  await page.clock.fastForward(3100)
  await page.locator('.hud.quiet').waitFor({ state: 'attached' })
  assert.deepEqual(await lines(), ['auto', 10])
  await page.keyboard.press('ArrowDown')
  assert.deepEqual(await lines(), raised)
  assert.equal(requests, 1)
})
