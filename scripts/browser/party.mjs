import assert from 'node:assert/strict'
import { movie, respond } from './catalog.mjs'
import { server } from './fixtures.mjs'
import { player } from './playback.mjs'

export const root = `${server}/api/v1/parties`
const room = () => ({
  id: 'group', item_id: 'm', item_title: 'The Crossing', duration_seconds: 120, state: 'lobby',
  seats: [{ user_id: 'viewer', display_name: 'Sam', ready: false, connected: true }], recent_chat: [],
})
export const timeline = (playing, position_seconds = 40, session_id = 'shared') => ({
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

export async function setup(t, platform, viewer) {
  const { page, log } = await player(t, 120, platform, viewer)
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

export async function join(page) {
  await page.getByText('Search', { exact: true }).click()
  await page.locator('article').getByText('Watch Together').click()
  await page.getByRole('button', { name: /Join .*Alex/ }).click()
}

export async function hold(page, url) {
  const pending = Promise.withResolvers()
  await page.route(url, route => { pending.resolve(route) }, { times: 1 })
  return () => pending.promise
}
