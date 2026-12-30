import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { argv } from 'node:process'
import { test } from 'node:test'
import { films, home, listing, movie, respond } from './browser/catalog.mjs'
import { server, user } from './browser/fixtures.mjs'
import { player } from './browser/playback.mjs'

assert.ok(argv[2] && argv[3], 'Supply the Beacon Passage directory and a new screenshot directory')
const source = resolve(argv[2])
const output = resolve(argv[3])
const title = 'Beacon Passage'
const anchor = 80

function prepare(cwd) {
  const file = join(source, `${title}.mp4`)
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(anchor), '-i', file, '-map', '0:v', '-map', '0:a',
    '-c', 'copy', '-hls_time', '6', '-hls_list_size', '0', '-f', 'hls', 'scene.m3u8'], { cwd })
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-map', '0:s:0', 'scene.vtt'], { cwd })
}

async function library(page, item, cwd) {
  const progress = { completed: false, position_seconds: anchor, duration_seconds: 180 }
  const film = movie({ title, ...progress, runtime: 3, genres: [{ id: 'g', name: 'Animation' }],
    overview: 'As the sun rises over the bay, a lone sailboat follows the beacon to the western shore.',
    poster_url: '/api/v1/items/m/images/poster', backdrop_url: '/api/v1/items/m/images/backdrop' })
  await respond(page, 'home', home({ continue_watching: [film], libraries: [{ ...films(), item_count: 1 }] }))
  await respond(page, 'search?*', listing([{ kind: 'movie', item: film }]))
  await respond(page, 'items/m', film)
  await respond(page, 'items/m/markers', { markers: [] })
  await page.route(`${item}/next-up`, route => route.fulfill({ status: 204 }))
  await page.route(`${item}/playback-state`, route => route.request().method() === 'PUT'
    ? route.fallback() : route.fulfill({ json: progress }))
  for (const art of ['poster', 'backdrop']) {
    await page.route(`${item}/images/${art}`, route => route.fulfill({ path: join(source, `${art}.jpg`) }))
  }
  await page.route(`${item}/subtitles/cc`, route => route.fulfill({ path: join(cwd, 'scene.vtt'), contentType: 'text/vtt' }))
  const prefix = `${server}/api/v1/hls/session-1/`
  await page.route(`${prefix}**`, route => {
    const file = route.request().url().slice(prefix.length)
    assert.match(file, /^(master\.m3u8|scene\d+\.ts)$/)
    return route.fulfill({ path: join(cwd, file === 'master.m3u8' ? 'scene.m3u8' : file) })
  })
}

async function capture(t, platform, cwd) {
  const viewer = user()
  viewer.profile = { ...viewer.profile, display_name: 'Nouro', avatar_key: '38' }
  const { page, item, log } = await player(t, 180, platform, viewer)
  const shot = name => page.screenshot({ path: join(output, `${platform}-${name}.png`), animations: 'disabled' })
  await page.setViewportSize({ width: 1920, height: 1080 })
  await library(page, item, cwd)
  await page.reload()
  await page.locator('[data-key=play]:focus').waitFor()
  await page.locator('.backdrop[src^="blob:"]').evaluate(image => image.decode())
  await page.getByText('Nouro').waitFor()
  await shot('home')
  await page.getByRole('navigation').getByText('Search', { exact: true }).click()
  await page.getByLabel('Search by title').fill('Beacon')
  await page.keyboard.press('Enter')
  await page.locator('.tile:focus .poster[src^="blob:"]').evaluate(image => image.decode())
  await shot('search')
  await page.keyboard.press('Enter')
  await page.getByText('Resume', { exact: true }).waitFor()
  await page.locator('.detail .backdrop[src^="blob:"]').evaluate(image => image.decode())
  await shot('details')
  await page.keyboard.press('Enter')
  await page.getByText('Subtitles: Off').click()
  await page.getByRole('button', { name: 'en', exact: true }).click()
  await page.waitForFunction(() => globalThis.document.querySelector('video track')?.track.activeCues?.[0]?.text
    === 'The sail passes across the reflection.')
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Play', { exact: true }).waitFor()
  assert.ok(await page.locator('video').evaluate(video => video.videoWidth === 1280 && video.webkitAudioDecodedByteCount > 0))
  await shot('playback')
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  assert.equal(log.starts[0].start_seconds, anchor)
  assert.deepEqual(log.stops, [log.starts[0].reader])
  assert.ok(log.saves.at(-1).position_seconds > anchor)
}

await test('rehearse search, resume and captions with Beacon Passage', async t => {
  mkdirSync(output)
  const cwd = mkdtempSync(join(tmpdir(), 'mariner-review-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  prepare(cwd)
  for (const platform of ['webos', 'tizen']) await capture(t, platform, cwd)
})
