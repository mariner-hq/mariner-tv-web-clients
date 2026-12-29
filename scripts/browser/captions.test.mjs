import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player } from './playback.mjs'
import { respond } from './catalog.mjs'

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
