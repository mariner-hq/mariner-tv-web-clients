import assert from 'node:assert/strict'
import { test } from 'node:test'
import { respond } from './catalog.mjs'
import { nextEpisode, player } from './playback.mjs'

await test('previous episode follows the server across seasons and resumes the destination', async t => {
  const { page, log } = await player(t)
  await nextEpisode(page)
  await respond(page, 'items/m/previous-episode', { id: 'n', title: 'Last winter', season_number: 1 })
  await page.route('**/items/m/next-up', route => route.fulfill({ status: 204 }))
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  const previous = page.getByRole('button', { name: 'Previous episode' })
  await previous.focus()
  await previous.getByText('Last winter').waitFor()
  const started = page.waitForRequest(/items\/n\/hls\?/)
  await page.keyboard.press('Enter')
  assert.match((await started).url(), /start_seconds=12/)
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.equal(await previous.count(), 0)
  assert.deepEqual(log.stops, [log.starts[0].reader])
})
