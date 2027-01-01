import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { server } from './browser/fixtures.mjs'
import { player } from './browser/playback.mjs'

async function paused(t, platform, cwd) {
  const { page, log } = await player(t, 165, platform)
  const requests = []
  const missing = new Set()
  await page.route(`${server}/api/v1/hls/session-1/low/*`, route => {
    const file = route.request().url().split('/').at(-1)
    if (file.endsWith('.ts')) requests.push(file)
    if (missing.has(file)) return route.fulfill({ status: 404 })
    return route.fulfill({ path: join(cwd, file === 'playlist.m3u8' ? 'video.m3u8' : file) })
  })
  await page.keyboard.press('Enter')
  const video = page.locator('video')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .2)
  await page.keyboard.press('Space')
  return { page, log, video, requests, missing }
}

async function jump(page, value) {
  const slider = page.locator('.timeline input')
  await slider.focus()
  await slider.fill(String(value))
  await slider.press('Enter')
}

async function exercise(t, platform, cwd) {
  const { page, log, video, requests, missing } = await paused(t, platform, cwd)
  const start = await video.evaluate(v => v.currentTime)
  for (const [i, step] of [1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1, 0].entries()) {
    const before = await video.evaluate(v => [v.currentTime, v.buffered.start(0), v.buffered.end(v.buffered.length - 1)])
    const tick = Date.now()
    const command = i < 6 ? 'Forward' : 'Rewind'
    await page.getByRole('button', { name: `${command} 10 seconds` }).click()
    await page.waitForFunction(target => {
      const v = globalThis.document.querySelector('video')
      return v && !v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - target) < .1
    }, start + step * 10)
    t.diagnostic(JSON.stringify({ platform, step, before, ms: Date.now() - tick, reads: requests.length }))
    assert.equal(log.starts.length, 1)
    assert.equal(await video.evaluate(v => v.paused), true)
  }
  assert.ok(requests.filter(file => file === 'video0.ts').length >= 2)
  // Jump beyond the forward buffer, then simulate server-side eviction on rewind.
  await jump(page, 158)
  await page.waitForFunction(() => {
    const v = globalThis.document.querySelector('video')
    return v.currentTime === 113 && !v.seeking && v.buffered.start(0) > 0
  })
  assert.equal(log.starts.length, 1)
  missing.add('video0.ts')
  await page.evaluate(() => {
    globalThis.dispatchEvent(new globalThis.Event('blur'))
    globalThis.dispatchEvent(new globalThis.Event('focus'))
  })
  await jump(page, 46)
  await page.waitForFunction(() => {
    const v = globalThis.document.querySelector('video')
    return v.currentTime === 0 && v.readyState >= 2
  })
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 46])
  assert.equal(await video.evaluate(v => v.paused), true)
}

async function wake(t, platform, cwd, expire) {
  const { page, video, requests, missing, log } = await paused(t, platform, cwd)
  await page.waitForFunction(() => globalThis.document.querySelector('video').buffered.end(0) >= 45)
  const edge = await video.evaluate(v => {
    globalThis.dispatchEvent(new globalThis.Event('blur'))
    return v.buffered.end(0)
  })
  if (expire) for (let i = 8; i < 20; i++) missing.add(`video${i}.ts`)
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('focus')))
  await page.keyboard.press('Space')
  await page.waitForFunction(() => globalThis.document.querySelector('video').currentTime > .6)
  if (expire) {
    await page.waitForRequest('**/session-2/master.m3u8', { timeout: 7000 })
    await page.waitForFunction(() => globalThis.document.querySelector('video').currentTime > .2)
    assert.equal(log.starts.length, 2)
    t.diagnostic(JSON.stringify({ platform, requests, starts: log.starts.map(s => s.start_seconds) }))
    assert.ok(requests.includes('video8.ts'))
    assert.ok(log.starts[1].start_seconds > 45 && log.starts[1].start_seconds < 45 + edge)
    assert.deepEqual(log.stops, [log.starts[0].reader])
    return
  }
  await video.evaluate(v => { v.playbackRate = 6 })
  await page.waitForFunction(at => globalThis.document.querySelector('video').currentTime > at + 1, edge, { timeout: 16000 })
  await page.keyboard.press('Space')
  const end = await video.evaluate(v => v.buffered.end(v.buffered.length - 1))
  assert.ok(requests.includes('video8.ts') && end < 113)
  await jump(page, 158)
  await page.waitForFunction(() => {
    const v = globalThis.document.querySelector('video')
    return v.currentTime === 113 && v.readyState >= 2 && !v.seeking
  })
  assert.ok(requests.includes('video18.ts'))
  assert.equal(log.starts.length, 1)
  t.diagnostic(JSON.stringify({ platform, edge, end, seek: 113, starts: log.starts.length }))
}

await test('repeated skips reuse the generated playlist across buffer boundaries', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'mariner-seek-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=160x90:rate=24',
    '-t', '120', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '48', '-sc_threshold', '0',
    '-f', 'hls', '-hls_time', '6', '-hls_list_size', '0', 'video.m3u8'], { cwd })
  await Promise.all(['webos', 'tizen'].map(platform => exercise(t, platform, cwd)))
  for (const expire of [false, true]) {
    await Promise.all(['webos', 'tizen'].map(platform => wake(t, platform, cwd, expire)))
  }
})
