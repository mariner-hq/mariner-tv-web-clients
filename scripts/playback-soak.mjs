import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { URL } from 'node:url'
import { server } from './browser/fixtures.mjs'
import { player } from './browser/playback.mjs'

const seconds = 120
const segment = 4
const formats = ['mpegts', 'fmp4']

function generate(directory) {
  const ffmpeg = (...args) => execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', ...args], { cwd: directory })
  ffmpeg('-f', 'lavfi', '-i', 'testsrc2=size=480x270:rate=24', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-t', String(seconds), '-vf', 'scale=1920:1080', '-c:v', 'libx264', '-threads', '4', '-preset', 'veryfast',
    '-crf', '25', '-g', String(segment * 24), '-sc_threshold', '0', '-c:a', 'aac', 'source.mp4')
  for (const format of formats) {
    mkdirSync(join(directory, format))
    ffmpeg('-i', 'source.mp4', '-c', 'copy', '-f', 'hls', '-hls_time', String(segment),
      '-hls_playlist_type', 'vod', '-hls_segment_type', format, `${format}/video.m3u8`)
  }
}

async function serve(page, directory) {
  const seen = new Set()
  await page.route(`${server}/api/v1/hls/session-1/**`, route => {
    const request = route.request()
    assert.equal(request.headers().authorization, 'Bearer test-token')
    const file = new URL(request.url()).pathname.split('/').at(-1)
    if (file === 'master.m3u8') return route.fulfill({
      body: '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=4000000,RESOLUTION=1920x1080\nvideo.m3u8\n',
    })
    assert.match(file, /^(video\.m3u8|init\.mp4|video\d+\.(ts|m4s))$/)
    if (/\.(ts|m4s)$/.test(file)) seen.add(file)
    return route.fulfill({ path: join(directory, file) })
  })
  return seen
}

function measure() {
  const video = globalThis.document.querySelector('video')
  const stats = globalThis.stats = { ahead: 0, behindWhileLoading: 0, retained: 0, samples: 0 }
  video.addEventListener('timeupdate', () => {
    const { buffered, currentTime } = video
    if (!buffered.length) return
    stats.samples++
    const end = buffered.end(buffered.length - 1)
    stats.retained = Math.max(stats.retained, end - buffered.start(0))
    stats.ahead = Math.max(stats.ahead, end - currentTime)
    // hls.js stops trimming after the last fragment closes the SourceBuffer.
    if (end < video.duration - .1) {
      stats.behindWhileLoading = Math.max(stats.behindWhileLoading, currentTime - buffered.start(0))
    }
  })
}

async function run(t, platform, directory) {
  const { page, log } = await player(t, 45 + seconds, platform)
  const seen = await serve(page, directory)
  await page.keyboard.press('Enter')
  await page.locator('video').waitFor()
  await page.evaluate(measure)
  await page.locator('.finish').waitFor({ timeout: (seconds + 40) * 1000 })
  const stats = await page.locator('video').evaluate(video => {
    const { totalVideoFrames, droppedVideoFrames } = video.getVideoPlaybackQuality()
    return { ...globalThis.stats, width: video.videoWidth, height: video.videoHeight, totalVideoFrames, droppedVideoFrames }
  })
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  t.diagnostic(JSON.stringify({ platform, ...stats, segments: seen.size, writes: log.saves.length }))
  assert.deepEqual([stats.width, stats.height], [1920, 1080])
  assert.ok(stats.totalVideoFrames > stats.droppedVideoFrames && stats.samples > seconds)
  // Trimming and fetching work at fragment boundaries, with a retained keyframe.
  assert.ok(stats.behindWhileLoading <= 30 + 2 * segment && stats.ahead <= 45 + 2 * segment)
  assert.ok(stats.retained <= 30 + 45 + 2 * segment)
  assert.equal(seen.size, seconds / segment)
  assert.equal(log.starts.length, 1)
  assert.deepEqual(log.stops, [log.starts[0].reader])
  assert.ok(log.saves.length >= 10)
  assert.equal(log.saves.at(-1).position_seconds, 45 + seconds)
}

await test('two-minute HLS playback on packaged TV builds', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'mariner-media-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  generate(directory)
  await Promise.all([run(t, 'webos', join(directory, 'mpegts')), run(t, 'tizen', join(directory, 'fmp4'))])
})
