import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { server } from './browser/fixtures.mjs'
import { player } from './browser/playback.mjs'

function generate(cwd) {
  execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'testsrc2=size=480x270:rate=24', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-t', '48', '-map', '0:v', '-map', '1:a', '-map', '0:v', '-map', '1:a',
    '-filter:v:0', 'scale=1280:720', '-filter:v:1', 'scale=1920:1080',
    '-c:v', 'libx264', '-threads:v', '3', '-preset', 'veryfast', '-g', '48', '-sc_threshold', '0',
    '-b:v:0', '2500k', '-b:v:1', '5000k', '-c:a', 'aac', '-b:a', '128k',
    '-f', 'hls', '-hls_time', '6', '-hls_playlist_type', 'vod', '-hls_flags', 'independent_segments',
    '-var_stream_map', 'v:0,a:0,name:720p v:1,a:1,name:1080p', '-master_pl_name', 'master.m3u8',
    '-hls_segment_filename', '%v/segment_%03d.ts', '%v/playlist.m3u8'], { cwd })
}

async function select(page, height) {
  await page.mouse.move(300, 300)
  await page.getByRole('button', { name: /^Quality:/ }).click()
  await page.getByText(new RegExp(`^${height}p ·`)).click()
  return observe(page, height, 18000)
}

async function exercise(t, platform, cwd, automatic) {
  const { page, log } = await player(t, 93, platform)
  await page.setViewportSize({ width: 1920, height: 1080 })
  const prefix = `${server}/api/v1/hls/session-1/`
  await page.route(`${prefix}**`, route => {
    const request = route.request()
    assert.equal(request.headers().authorization, 'Bearer test-token')
    const path = request.url().slice(prefix.length)
    assert.match(path, /^(master\.m3u8|(720|1080)p\/(playlist\.m3u8|segment_\d+\.ts))$/)
    return route.fulfill({ path: join(cwd, path) })
  })
  if (automatic) await page.evaluate(constrain)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .2)
  const first = await page.locator('video').evaluate(video => {
    globalThis.waits = 0
    video.addEventListener('waiting', () => { globalThis.waits++ })
    return video.videoHeight
  })
  const change = automatic ? observe : select
  const switched = await change(page, first === 720 ? 1080 : 720)
  const restored = await change(page, first)
  const waits = await page.evaluate(() => globalThis.waits)
  t.diagnostic(JSON.stringify({ platform, automatic, first, switched, restored, waits }))
  if (automatic) {
    assert.equal(first, 720)
    assert.equal(waits, 0)
  }
  assert.ok([720, 1080].includes(first))
  assert.ok(restored.time > switched.time)
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  assert.equal(log.starts.length, 1)
  assert.deepEqual(log.stops, [log.starts[0].reader])
  assert.ok(log.saves.at(-1).position_seconds >= 45 + restored.time - 1)
}

// Slow the body after headers arrive so the loader measures transfer time,
// not the latency of a Playwright route waiting to send its response.
function constrain() {
  const response = globalThis.Response.prototype
  const read = response.arrayBuffer
  let high = 0
  response.arrayBuffer = async function () {
    const data = await read.call(this)
    if (this.url.endsWith('.ts')) {
      if (this.url.includes('/1080p/')) high++
      const mbps = high >= 2 ? 4 : 16
      await new Promise(resolve => globalThis.setTimeout(resolve, data.byteLength * 8 / (1000 * mbps)))
    }
    return data
  }
}

async function observe(page, height, timeout = 35000) {
  await page.waitForFunction(target => {
    const video = globalThis.document.querySelector('video')
    return video.videoHeight === target && !video.paused && video.readyState >= 3
  }, height, { timeout })
  return page.locator('video').evaluate(video => ({ height: video.videoHeight, time: video.currentTime }))
}

await test('manual and automatic quality changes on the same timeline', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'mariner-quality-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  generate(cwd)
  for (const automatic of [true, false]) {
    await Promise.all(['webos', 'tizen'].map(platform => exercise(t, platform, cwd, automatic)))
  }
})
