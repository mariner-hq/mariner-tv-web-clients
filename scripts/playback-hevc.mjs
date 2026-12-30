import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { server } from './browser/fixtures.mjs'
import { player } from './browser/playback.mjs'

// Stop at the MSE boundary: desktop Chrome may lack an HEVC decoder.
function observe() {
  const source = globalThis.MediaSource
  const supported = source.isTypeSupported.bind(source)
  source.isTypeSupported = type => /hvc1|hev1/.test(type) || supported(type)
  const add = source.prototype.addSourceBuffer
  source.prototype.addSourceBuffer = function (type) {
    if (type.startsWith('video/')) globalThis.videoType = type
    return add.call(this, type)
  }
}

await test('packaged HLS engines recognize HEVC Main 10 in an MPEG-TS segment', async t => {
  const clip = execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'testsrc2=size=160x90:rate=24', '-t', '5',
    '-pix_fmt', 'yuv420p10le', '-color_primaries', 'bt2020', '-color_trc', 'smpte2084',
    '-colorspace', 'bt2020nc', '-c:v', 'libx265', '-preset', 'ultrafast',
    '-x265-params', 'pools=2:log-level=error', '-f', 'mpegts', 'pipe:1'])
  for (const platform of ['webos', 'tizen']) {
    const { page } = await player(t, 120, platform)
    await page.evaluate(observe)
    await page.route(`${server}/api/v1/hls/*/low/clip.ts`, route => {
      assert.equal(route.request().headers().authorization, 'Bearer test-token')
      return route.fulfill({ body: clip, contentType: 'video/mp2t' })
    })
    await page.keyboard.press('Enter')
    const type = await page.waitForFunction(() => globalThis.videoType)
    t.diagnostic(`${platform}: ${await type.jsonValue()}`)
    assert.match(await type.jsonValue(), /(?:hvc1|hev1)\.2\./)
  }
})
