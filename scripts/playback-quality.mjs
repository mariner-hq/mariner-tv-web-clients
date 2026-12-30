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
  await page.waitForFunction(target => {
    const video = globalThis.document.querySelector('video')
    return video.videoHeight === target && !video.paused && video.readyState >= 3
  }, height, { timeout: 18000 })
  return page.locator('video').evaluate(video => ({ height: video.videoHeight, time: video.currentTime }))
}

async function exercise(t, platform, cwd) {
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
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .2)
  const first = await page.locator('video').evaluate(video => video.videoHeight)
  const switched = await select(page, first === 720 ? 1080 : 720)
  const restored = await select(page, first)
  t.diagnostic(JSON.stringify({ platform, first, switched, restored }))
  assert.ok([720, 1080].includes(first))
  assert.ok(restored.time > switched.time)
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  assert.equal(log.starts.length, 1)
  assert.deepEqual(log.stops, [log.starts[0].reader])
  assert.ok(log.saves.at(-1).position_seconds >= 45 + restored.time - 1)
}

await test('manual quality switches change decoded resolution on the same timeline', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'mariner-quality-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  generate(cwd)
  await Promise.all(['webos', 'tizen'].map(platform => exercise(t, platform, cwd)))
})
