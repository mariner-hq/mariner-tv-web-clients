import assert from 'node:assert/strict'
import { test } from 'node:test'
import { URL } from 'node:url'
import { player, pausedAt } from './playback.mjs'
import { respond } from './catalog.mjs'

// The clip remains SDR. These fixtures verify negotiation, never HDR decoding.
async function setup(t, capability, delivered = 'hdr10') {
  const { page, item } = await player(t)
  await respond(page, 'items/m/technical-info', {
    source_hdr: capability !== 'source', hdr_output_available: capability !== 'server',
    hdr_output_codec: capability === 'codec' ? 'av1' : 'hevc', audio_tracks: [],
  })
  await page.evaluate(missing => {
    const host = globalThis
    const supports = host.MediaSource.isTypeSupported.bind(host.MediaSource)
    host.MediaSource.isTypeSupported = type => type.includes('vc1.2.') ? missing !== 'decoder' : supports(type)
    host.matchMedia = query => ({ matches: missing !== 'display' && query === '(video-dynamic-range: high)' })
  }, capability)
  const requests = []
  await page.route(`${item}/hls?*`, route => {
    const query = new URL(route.request().url()).searchParams
    requests.push(query.get('hdr'))
    if (!query.has('hdr')) return route.fallback()
    if (delivered === 'error') return route.fulfill({ status: 422 })
    return route.fulfill({ json: {
      session_id: 'high', master_playlist_url: '/api/v1/hls/high/master.m3u8',
      duration_seconds: 120, start_seconds: Number(query.get('start_seconds')), delivered_mode: delivered,
    } })
  })
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .4)
  await page.keyboard.press('Space')
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor()
  return { page, requests }
}

for (const missing of ['source', 'server', 'decoder', 'display', 'codec']) {
  await test(`HDR stays unavailable without a compatible ${missing}`, async t => {
    const { page, requests } = await setup(t, missing)
    assert.equal(await page.getByRole('button', { name: /HDR/ }).count(), 0)
    assert.deepEqual(requests, [null])
  })
}

await test('an unbuffered seek keeps the requested range and reports the server output', async t => {
  const { page, requests } = await setup(t, 'supported', 'hlg')
  await page.getByText('HDR: Off').click()
  await page.getByText('HDR: HLG').waitFor()
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.readyState >= 3)
  const replacement = page.waitForRequest(/\/items\/m\/hls\?/)
  await page.getByRole('button', { name: 'Forward 10 seconds' }).click()
  const query = new URL((await replacement).url()).searchParams
  assert.ok(Number(query.get('start_seconds')) >= 55)
  assert.deepEqual(requests, [null, 'true', 'true'])
})

for (const mode of ['hdr10', 'sdr_tone_mapped', 'error']) {
  await test(`explicit HDR request preserves pause and allows SDR recovery: ${mode}`, async t => {
    const { page, requests } = await setup(t, 'supported', mode)
    const at = await page.locator('.timeline input').evaluate(el => el.valueAsNumber)
    const button = name => page.getByRole('button', { name, exact: true })
    await button('HDR: Off').click()
    if (mode === 'error') await button('SDR').click()
    else {
      const active = button(mode === 'hdr10' ? 'HDR: HDR10' : 'HDR: SDR')
      await active.waitFor()
      await pausedAt(page, at)
      await active.click()
    }
    await button('HDR: Off').waitFor()
    await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentSrc.startsWith('blob:'))
    await pausedAt(page, at)
    assert.deepEqual(requests, [null, 'true', null])
  })
}
