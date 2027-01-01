import assert from 'node:assert/strict'
import { server } from './fixtures.mjs'

export function technical(container, behavior) {
  return {
    probe_state: 'ok', source_hdr: false, high_bit_depth: false, audio_tracks: [{ codec: 'aac', channels: 2 }],
    ...behavior === 'multi' && { hls_audio_selection: true, preferred_audio_index: 7, audio_tracks: [
      { track_index: 2, codec: 'dts', channels: 6 }, { track_index: 7, codec: 'aac', channels: 2 }] },
    summary: { container, video_codec: 'h264', video_profile: 'High', video_pix_fmt: 'yuv420p',
      resolution_width: 160, resolution_height: 90, video_frame_rate: 5, duration_seconds: container === 'mp4' ? 60 : 105 },
  }
}

export async function provide(page, behavior, item, url) {
  await page.evaluate(() => {
    globalThis.calls = []
    globalThis.renewals = 0
    globalThis.revoked = 0
  })
  await page.route(`${item}/playback-grants`, async route => {
    const request = route.request()
    assert.equal(request.headers().authorization, 'Bearer test-token')
    assert.equal(request.method(), 'POST')
    const body = request.postDataJSON()
    await page.evaluate(data => globalThis.calls.push(data), body)
    if (behavior === 'legacy') return route.fulfill({ status: 404, json: { code: 'not_found', message: 'endpoint not found' } })
    if (behavior === 'unsupported') return route.fulfill({ status: 422 })
    if (behavior === 'defer') await page.evaluate(() => new Promise(resolve => { globalThis.grant = resolve }))
    const playback_url = behavior === 'foreign' ? 'https://other.example.test/fixture.mp4' : url.slice(server.length) + body.start_seconds
    return route.fulfill({ json: { grant_id: 'handle', playback_url, renew_after_seconds: 300, expires_in_seconds: 360 } })
  })
  await page.route(`${server}/api/v1/playback-grants/handle**`, async route => {
    assert.equal(route.request().headers().authorization, 'Bearer test-token')
    if (route.request().method() === 'DELETE') {
      await page.evaluate(() => globalThis.revoked++)
      return route.fulfill({ status: 204 })
    }
    assert.ok(route.request().url().endsWith('/renew'))
    await page.evaluate(() => globalThis.renewals++)
    if (behavior === 'renew401') return route.fulfill({ status: 401 })
    return route.fulfill({ json: { renew_after_seconds: 60, expires_in_seconds: 120 } })
  })
}
