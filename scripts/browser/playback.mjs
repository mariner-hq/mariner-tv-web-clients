import assert from 'node:assert/strict'
import { URL } from 'node:url'
import { home, respond } from './catalog.mjs'
import { screen, server, withSession } from './fixtures.mjs'

const master = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=200000,RESOLUTION=160x90\nlow/playlist.m3u8\n'
const playlist = '#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXT-X-MEDIA-SEQUENCE:0\n#EXTINF:5,\nclip.ts\n#EXT-X-ENDLIST\n'

function media(route, log, duration_seconds) {
  const request = route.request()
  const url = new URL(request.url())
  assert.equal(request.headers().authorization, 'Bearer test-token')
  const reader = url.searchParams.get('client_session_id')
  if (request.method() === 'DELETE') {
    log.stops.push(reader)
    return route.fulfill({ status: 204 })
  }
  if (url.pathname.endsWith('/hls')) {
    const start_seconds = Number(url.searchParams.get('start_seconds'))
    log.starts.push({ reader, start_seconds })
    const session_id = `session-${log.starts.length}`
    return route.fulfill({ json: {
      session_id, master_playlist_url: `/api/v1/hls/${session_id}/master.m3u8`, start_seconds, duration_seconds,
    } })
  }
  if (url.pathname.endsWith('.ts')) return route.fulfill({ path: 'scripts/browser/teal.bin', contentType: 'video/mp2t' })
  return route.fulfill({ body: url.pathname.endsWith('master.m3u8') ? master : playlist })
}

export async function player(t, duration = 120, platform = 'browser', viewer) {
  const page = await screen(t)
  const log = { starts: [], stops: [], saves: [] }
  const item = `${server}/api/v1/items/m`
  await respond(page, 'home', home())
  await respond(page, 'me/preferences', { preferences: [] })
  await respond(page, 'items/m/markers', { markers: [{ kind: 'intro', start_seconds: 40, end_seconds: 60 }] })
  await respond(page, 'items/m/next-up', { id: 'n', title: 'Night Sky' })
  await page.route('**/items/*/previous-episode', route => route.fulfill({ status: 204 }))
  await respond(page, 'items/m/subtitles', [{ id: 'cc', format: 'vtt', language: 'en', servable: true }])
  await page.route(`${item}/subtitles/cc`, route => route.fulfill({
    contentType: 'text/vtt', body: 'WEBVTT\n\n00:00:45.000 --> 00:00:49.000\nHello\n',
  }))
  await page.route(`${item}/playback-state`, route => {
    if (route.request().method() === 'PUT') {
      log.saves.push(route.request().postDataJSON())
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ json: { position_seconds: 45, duration_seconds: 120, completed: false } })
  })
  await page.route(`${item}/hls?*`, route => media(route, log, duration))
  await page.route(`${server}/api/v1/hls/**`, route => media(route, log))
  await withSession(page, platform, viewer)
  await page.getByText('Resume', { exact: true }).waitFor()
  return { page, log, item }
}

export async function nextEpisode(page) {
  await respond(page, 'items/n/playback-state', { position_seconds: 12, duration_seconds: 120, completed: false })
  await respond(page, 'items/n/markers', { markers: [] })
  await respond(page, 'items/n/subtitles', [])
  await page.route(`${server}/api/v1/items/n/next-up`, route => route.fulfill({ status: 204 }))
  await page.route(`${server}/api/v1/items/n/hls?*`, route => route.fulfill({ json: {
    session_id: 'episode', start_seconds: Number(new URL(route.request().url()).searchParams.get('start_seconds')),
    duration_seconds: 120, master_playlist_url: '/api/v1/hls/episode/master.m3u8',
  } }))
}

export async function pausedAt(page, position) {
  await page.waitForFunction(target => {
    const video = globalThis.document.querySelector('video')
    const slider = globalThis.document.querySelector('.timeline input')
    return video?.readyState >= 3 && !video.seeking && slider && Math.abs(slider.valueAsNumber - target) < .1
  }, position)
  assert.equal(await page.locator('video').evaluate(video => video.paused), true)
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor()
}

export async function finish(t, autoplay, duration = 50, target = 'stay', wait = 1) {
  const fixture = await player(t, duration)
  const { page } = fixture
  if (autoplay !== undefined) {
    await respond(page, 'me/preferences', { preferences: [
      { key: 'playback.autoplay_next', value: autoplay },
      { key: 'playback.next_up_wait', value: wait },
      { key: 'playback.on_finish', value: target },
    ] })
  }
  const settings = page.waitForResponse(response => response.url().endsWith('/me/preferences'))
  await page.keyboard.press('Enter')
  await settings
  await page.getByText('Pause', { exact: true }).waitFor()
  await page.locator('video').evaluate(video => { video.currentTime = 4.6 })
  return fixture
}
