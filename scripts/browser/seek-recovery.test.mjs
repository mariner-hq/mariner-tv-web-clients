import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player } from './playback.mjs'

await test('retry after a failed far seek keeps the requested position without saving unwatched time', async t => {
  const { page, item, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.route(`${item}/hls?*`, route => route.fulfill({ status: 503 }), { times: 1 })
  await page.getByText('Skip intro').click()
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 60])
  assert.ok(log.saves.every(save => save.position_seconds < 60))
})
