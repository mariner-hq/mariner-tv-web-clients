import assert from 'node:assert/strict'
import { test } from 'node:test'
import { episode, filmEntry, listing, movie, respond, season, show } from './catalog.mjs'
import { server } from './fixtures.mjs'
import { player } from './playback.mjs'

const root = `${server}/api/v1/parties`
const room = () => ({
  id: 'group', item_id: 'm', item_title: 'The Crossing', duration_seconds: 120, state: 'lobby',
  seats: [{ user_id: 'viewer', display_name: 'Sam', ready: false, connected: true }], recent_chat: [],
})
const timeline = (playing, position_seconds = 40, session_id = 'shared') => ({
  playing, position_seconds, session: { session_id, session_start_seconds: 40 },
})

// Playwright route.fulfill closes the body; keep a streaming response for the room.
async function events(page) {
  await page.evaluate(() => {
    const send = globalThis.fetch
    globalThis.fetch = (url, init) => {
      if (!url.endsWith('/parties/group/events')) return send(url, init)
      globalThis.auth = init.headers.get('Authorization')
      return Promise.resolve(new globalThis.Response(new globalThis.ReadableStream({
        start(controller) {
          globalThis.emit = payload => {
            const text = `: keep-alive\n\nevent: ${payload.event}\ndata: ${JSON.stringify(payload)}\n\n`
            const bytes = new globalThis.TextEncoder().encode(text)
            controller.enqueue(bytes.slice(0, 27))
            controller.enqueue(bytes.slice(27))
          }
          globalThis.drop = () => controller.close()
        },
        cancel() { globalThis.cancelled = true },
      }), { headers: { 'Content-Type': 'text/event-stream' } }))
    }
  })
}

async function setup(t) {
  const { page, log } = await player(t)
  await events(page)
  const detail = room()
  await respond(page, 'items/m', movie())
  await respond(page, 'parties/group', detail)
  await respond(page, 'parties/group/join', detail)
  await page.route(root, route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [
      { ...detail, seat_count: 1, created_by_name: 'Alex' },
    ] })
    assert.deepEqual(route.request().postDataJSON(), { item_id: detail.item_id })
    return route.fulfill({ json: detail })
  })
  await page.route(`${root}/group/ready`, route => {
    detail.seats[0].ready = route.request().postDataJSON().ready
    return route.fulfill({ json: detail })
  })
  await page.route(`${root}/group/start`, route => {
    detail.state = 'live'
    detail.transport = timeline(true)
    return route.fulfill({ json: detail })
  })
  for (const action of ['control', 'chat', 'leave']) {
    await page.route(`${root}/group/${action}`, route => route.fulfill({ status: 204 }))
  }
  return { page, log, detail }
}

await test('create, ready, start, synchronize shared HLS and leave without ending it', async t => {
  const { page, log, detail } = await setup(t)
  await page.getByText('Details', { exact: true }).click()
  await page.locator('article').getByText('Watch Together').click()
  await page.getByText('Create party').click()
  await page.getByRole('button', { name: 'Ready' }).click()
  await page.getByText('Sam · Ready', { exact: false }).waitFor()
  assert.ok(await page.getByText('Start', { exact: true }).isDisabled())
  detail.seats.push({ user_id: 'friend', display_name: 'Alex', ready: true, connected: true })
  await page.evaluate(seats => globalThis.emit({ event: 'party.updated', state: 'lobby', seats }), detail.seats)
  await page.getByText('Start', { exact: true }).click()
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 0)
  assert.equal(await page.evaluate(() => globalThis.auth), 'Bearer test-token')
  const pause = page.waitForRequest(`${root}/group/control`)
  await page.getByText('Pause', { exact: true }).click()
  assert.deepEqual((await pause).postDataJSON(), { action: 'pause' })
  await page.evaluate(transport => globalThis.emit({ event: 'party.transport', transport }), timeline(false, 42))
  await page.waitForFunction(() => {
    const video = globalThis.document.querySelector('video')
    return video.paused && Math.abs(video.currentTime - 2) < 0.2
  })
  await page.getByText('Subtitles: Off').click()
  await page.getByRole('button', { name: 'en', exact: true }).click()
  await page.waitForFunction(() => globalThis.document.querySelector('video track')?.track.mode === 'showing')
  const seek = page.waitForRequest(`${root}/group/control`)
  await page.getByRole('button', { name: 'Forward 10 seconds' }).click()
  assert.deepEqual((await seek).postDataJSON(), { action: 'seek', position: 52 })
  const manifest = page.waitForRequest(`${server}/api/v1/hls/new/master.m3u8`)
  await page.evaluate(transport => globalThis.emit({ event: 'party.transport', transport }), timeline(true, 41, 'new'))
  await manifest
  const leave = page.waitForRequest(`${root}/group/leave`)
  await page.keyboard.press('Escape')
  assert.equal((await leave).method(), 'POST')
  await page.locator('[data-key=party]:focus').waitFor()
  assert.ok(await page.evaluate(() => globalThis.cancelled))
  assert.deepEqual(log, { starts: [], stops: [], saves: [] })
})

await test('join from Search, follow a remote start, send and receive chat, handle room end', async t => {
  const { page } = await setup(t)
  await page.getByText('Search', { exact: true }).click()
  await page.locator('article').getByText('Watch Together').click()
  await page.getByRole('button', { name: /Join .*Alex/ }).click()
  await page.getByRole('button', { name: 'Ready' }).waitFor()
  await page.evaluate(transport => globalThis.emit({ event: 'party.live', transport }), timeline(false))
  await page.getByRole('button', { name: 'Chat' }).click()
  const input = page.getByRole('textbox')
  await input.fill('Hello there')
  const chat = page.waitForRequest(`${root}/group/chat`)
  await page.keyboard.press('Enter')
  assert.deepEqual((await chat).postDataJSON(), { kind: 'text', body: 'Hello there' })
  await page.evaluate(() => globalThis.emit({
    event: 'party.chat', message: { id: 1, body: 'مرحبًا', display_name: 'Alex' },
  }))
  await page.getByRole('log').getByText(/مرحبًا/).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Chat' }).waitFor()
  await page.evaluate(() => globalThis.emit({ event: 'party.ended', reason: 'stream_failed' }))
  await page.getByText('Party ended').waitFor()
  assert.equal(await page.locator('video').count(), 0)
})

await test('an interrupted stream reconnects and restores the current party snapshot', async t => {
  const { page, detail } = await setup(t)
  await page.getByText('Search', { exact: true }).click()
  await page.locator('article').getByText('Watch Together').click()
  await page.getByRole('button', { name: /Join .*Alex/ }).click()
  await page.getByRole('button', { name: 'Ready' }).waitFor()
  await page.evaluate(() => globalThis.drop())
  await page.getByText('Reconnecting…').waitFor()
  detail.state = 'live'
  detail.transport = timeline(false)
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor()
  const leave = page.waitForRequest(`${root}/group/leave`)
  await page.getByText('Leave party').click()
  await leave
  await page.locator('[data-key=party]:focus').waitFor()
})

await test('remote chat reads history, sends a reaction and retains an unsent draft', async t => {
  const { page, detail } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(false)
  detail.recent_chat = Array.from({ length: 50 }, (_, id) => ({ id, display_name: 'Sam', body: `Message ${id}` }))
  await page.getByText('Search', { exact: true }).click()
  await page.locator('article').getByText('Watch Together').click()
  await page.getByRole('button', { name: /Join .*Alex/ }).click()
  const trigger = page.getByRole('button', { name: 'Chat', exact: true })
  await trigger.click()
  await page.locator('dialog input:focus').fill('Still writing')
  const log = page.getByRole('log')
  const bottom = await log.evaluate(node => node.scrollTop)
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  assert.ok(await log.evaluate(node => node.scrollTop) < bottom)
  await page.keyboard.press('Enter')
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  const sent = page.waitForRequest(`${root}/group/chat`)
  await page.keyboard.press('Enter')
  assert.deepEqual((await sent).postDataJSON(), { kind: 'reaction', body: '🔥' })
  await page.evaluate(() => globalThis.emit({
    event: 'party.chat', message: { id: 50, kind: 'reaction', body: '🔥', display_name: 'Sam' },
  }))
  await log.getByText('🔥').waitFor()
  assert.equal(await log.locator('p').count(), 50)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Enter')
  assert.equal(await page.getByRole('textbox').inputValue(), 'Still writing')
})

await test('joining an already paused room seeks relative to its anchor and routes media keys to the room', async t => {
  const { page, detail } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(false, 42)
  await page.getByText('Search', { exact: true }).click()
  await page.locator('article').getByText('Watch Together').click()
  await page.getByRole('button', { name: /Join .*Alex/ }).click()
  await page.waitForFunction(() => {
    const video = globalThis.document.querySelector('video')
    return video?.paused && video.readyState >= 2 && Math.abs(video.currentTime - 2) < 0.1
  })
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.getByRole('slider').inputValue(), '43')
  const seek = page.waitForRequest(`${root}/group/control`)
  await page.keyboard.press('Enter')
  assert.deepEqual((await seek).postDataJSON(), { action: 'seek', position: 43 })
  assert.equal(await page.getByRole('slider').inputValue(), '42')
  const play = page.waitForRequest(`${root}/group/control`)
  await page.evaluate(() => globalThis.document.dispatchEvent(
    new globalThis.KeyboardEvent('keydown', { keyCode: 415 })))
  assert.deepEqual((await play).postDataJSON(), { action: 'play' })
  assert.ok(await page.locator('video').evaluate(video => video.paused))
  await page.evaluate(transport => globalThis.emit({ event: 'party.transport', transport }), timeline(true, 42))
  await page.waitForFunction(() => !globalThis.document.querySelector('video').paused)
})

async function pick(page) {
  await page.getByText('Search', { exact: true }).click()
  await page.locator('article').getByText('Watch Together').click()
  await page.getByText('Create party').click()
  await page.locator('input:focus').fill('harbour')
  await page.keyboard.press('Enter')
}

await test('directory picker skips missing titles and music, and creates a movie room', async t => {
  const { page } = await setup(t)
  await respond(page, 'search?*', listing([
    { kind: 'music', item: movie({ id: 'song' }) },
    { kind: 'movie', item: movie({ missing_since: 1 }) }, filmEntry(),
  ]))
  await pick(page)
  await page.locator('[data-row=join] button:focus').waitFor()
  assert.equal(await page.locator('[data-row=join]').count(), 1)
  await page.keyboard.press('Enter')
  await page.getByText('Lobby', { exact: true }).waitFor()
})

await test('directory picker drills into series, restores focus on Back and creates an episode room', async t => {
  const { page, detail } = await setup(t)
  detail.item_id = 'e1'
  await respond(page, 'search?*', listing([filmEntry(), { kind: 'tv', show: show() }]))
  await respond(page, 'shows/tv', { show: show(), seasons: [season()] })
  await respond(page, 'seasons/s1/items?*', listing([episode()]))
  await pick(page)
  await page.getByText('Harbour').click()
  await page.getByText('Season 1').waitFor()
  await page.keyboard.press('Escape')
  for (const id of ['tv', 's1', 'e1']) {
    await page.locator(`[data-id=${id}]:focus`).waitFor()
    await page.keyboard.press('Enter')
  }
  await page.getByText('Lobby', { exact: true }).waitFor()
})
