import assert from 'node:assert/strict'
import { URL } from 'node:url'
import { home, respond } from './catalog.mjs'
import { screen, server, withSession } from './fixtures.mjs'

const master = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=200000,RESOLUTION=160x90\nlow/playlist.m3u8\n'
const playlist = '#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXT-X-MEDIA-SEQUENCE:0\n#EXTINF:5,\nclip.ts\n#EXT-X-ENDLIST\n'

function media(route, log) {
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
      session_id, master_playlist_url: `/api/v1/hls/${session_id}/master.m3u8`, start_seconds, duration_seconds: 120,
    } })
  }
  if (url.pathname.endsWith('.ts')) return route.fulfill({ path: 'scripts/browser/teal.bin', contentType: 'video/mp2t' })
  return route.fulfill({ body: url.pathname.endsWith('master.m3u8') ? master : playlist })
}

export async function player(t) {
  const page = await screen(t)
  const log = { starts: [], stops: [], saves: [] }
  const item = `${server}/api/v1/items/m`
  await respond(page, 'home', home())
  await respond(page, 'items/m/markers', { markers: [{ kind: 'intro', start_seconds: 40, end_seconds: 60 }] })
  await respond(page, 'items/m/next-up', { id: 'n', title: 'Night Sky' })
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
  await page.route(`${item}/hls?*`, route => media(route, log))
  await page.route(`${server}/api/v1/hls/**`, route => media(route, log))
  await withSession(page)
  await page.getByText('Resume', { exact: true }).waitFor()
  return { page, log, item }
}
