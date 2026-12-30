import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { URL } from 'node:url'
import { server } from './browser/fixtures.mjs'
import { player } from './browser/playback.mjs'

// Match the server's 1080p software encode, including six-second closed segments.
function fixture(cwd) {
  execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=24',
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=5.1',
    '-t', '24', '-c:v', 'libx264', '-threads', '4', '-preset', 'veryfast',
    '-b:v', '5000k', '-g', '48', '-keyint_min', '48', '-flags:v', '+cgop', '-sc_threshold', '0',
    '-c:a', 'aac', '-b:a', '128k', '-f', 'hls', '-hls_time', '6', '-hls_list_size', '0',
    '-hls_flags', 'independent_segments+temp_file', '-hls_segment_type', 'mpegts',
    '-var_stream_map', 'v:0,a:0,name:1080p', '-master_pl_name', 'master.m3u8',
    '-hls_segment_filename', '%v/segment_%03d.ts', '%v/playlist.m3u8'], { cwd })
  const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,channels',
    '-of', 'json', '1080p/segment_000.ts'], { cwd })
  assert.deepEqual(JSON.parse(probe).streams, [{ codec_name: 'h264' }, { codec_name: 'aac', channels: 6 }])
  const complete = readFileSync(join(cwd, '1080p/playlist.m3u8'), 'utf8')
  const growing = complete.slice(0, complete.lastIndexOf('#EXTINF'))
  assert.equal(growing.match(/#EXTINF/g)?.length, 3)
  return { complete, growing }
}

async function exercise(t, platform, cwd, { complete, growing }) {
  const { page, log } = await player(t, 69, platform)
  let polls = 0
  let attempts = 0
  const segments = new Set()
  await page.route(`${server}/api/v1/hls/session-1/**`, route => {
    const request = route.request()
    assert.equal(request.headers().authorization, 'Bearer test-token')
    const path = new URL(request.url()).pathname.split('/session-1/')[1]
    if (path === 'master.m3u8') return route.fulfill({ path: join(cwd, path) })
    if (path === '1080p/playlist.m3u8') return route.fulfill({ body: polls++ ? complete : growing })
    assert.match(path, /^1080p\/segment_00[0-3]\.ts$/)
    if (path.endsWith('001.ts') && ++attempts === 1) return route.fulfill({ status: 503 })
    segments.add(path)
    return route.fulfill({ path: join(cwd, path), contentType: 'video/mp2t' })
  })
  await page.keyboard.press('Enter')
  await page.locator('.finish').waitFor({ timeout: 40000 })
  const stats = await page.locator('video').evaluate(video => {
    const quality = video.getVideoPlaybackQuality()
    return { width: video.videoWidth, height: video.videoHeight, frames: quality.totalVideoFrames,
      dropped: quality.droppedVideoFrames, audioBytes: video.webkitAudioDecodedByteCount }
  })
  t.diagnostic(JSON.stringify({ platform, ...stats, polls, attempts, segments: segments.size }))
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  assert.deepEqual([stats.width, stats.height], [1920, 1080])
  assert.ok(stats.frames >= 570 && stats.frames > stats.dropped)
  assert.ok(stats.audioBytes > 0, 'Chrome must report decoded AAC bytes')
  assert.ok(polls >= 2 && attempts >= 2)
  assert.equal(segments.size, 4)
  assert.equal(log.starts.length, 1)
  assert.deepEqual(log.stops, [log.starts[0].reader])
  assert.equal(log.saves.at(-1).position_seconds, 69)
}

await test('growing HLS with 5.1 AAC survives a temporary segment failure', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'mariner-growing-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const lists = fixture(cwd)
  await Promise.all(['webos', 'tizen'].map(platform => exercise(t, platform, cwd, lists)))
})
