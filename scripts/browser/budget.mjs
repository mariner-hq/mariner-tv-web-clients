import { Buffer } from 'node:buffer'
import { films, home, movie, respond } from './catalog.mjs'
import { screen, server, withSession } from './fixtures.mjs'

export const rows = 13
export const columns = 4

// Count ownership at browser API boundaries, including fetches aborted
// before Playwright has dispatched their route handlers.
function observe() {
  const { URL, fetch, Worker } = globalThis
  const { createObjectURL, revokeObjectURL } = URL
  const urls = new Set()
  const workers = new Set()
  const pending = new Map()
  const controllers = new Map()
  globalThis.interruptPoster = url => controllers.get(url).abort()
  const stats = { started: 0, peak: 0, created: 0, spawned: 0 }
  globalThis.snapshot = () => ({ ...stats, urls: urls.size, workers: workers.size, pending: [...pending.values()] })
  URL.createObjectURL = blob => {
    const url = createObjectURL(blob)
    urls.add(url)
    stats.created++
    return url
  }
  URL.revokeObjectURL = url => {
    revokeObjectURL(url)
    urls.delete(url)
  }
  globalThis.Worker = class extends Worker {
    constructor(...args) {
      super(...args)
      workers.add(this)
      stats.spawned++
    }
    terminate() {
      super.terminate()
      workers.delete(this)
    }
  }
  globalThis.fetch = (url, options) => {
    if (!String(url).includes('/images/poster')) return fetch(url, options)
    const controller = new globalThis.AbortController()
    const signal = globalThis.AbortSignal.any([options.signal, controller.signal])
    const response = fetch(url, { ...options, signal })
    controllers.set(url, controller)
    stats.started++
    pending.set(response, url)
    stats.peak = Math.max(stats.peak, pending.size)
    return response.finally(() => {
      pending.delete(response)
      if (controllers.get(url) === controller) controllers.delete(url)
    })
  }
}

export async function browse(t, hold = false) {
  const page = await screen(t)
  await page.addInitScript(observe)
  const jpg = await page.evaluate(() => {
    const canvas = globalThis.document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 1800
    return canvas.toDataURL('image/jpeg').split(',')[1]
  })
  const body = Buffer.from(jpg, 'base64')
  const recently_added = Array.from({ length: rows }, (_, i) => ({
    library: { ...films(), id: `g${i}` },
    recently_added: Array.from({ length: columns }, (_, j) => {
      const id = `a${i}_${j}`
      return { kind: 'movie', item: movie({ id, poster_url: `/api/v1/items/${id}/images/poster` }) }
    }),
  }))
  await respond(page, 'home', home({ recently_added }))
  await page.route(`${server}/api/v1/items/*/images/poster?size=thumb`, route => {
    if (!hold) return route.fulfill({ contentType: 'image/jpeg', body })
  })
  await withSession(page)
  await page.locator('[data-key=play]:focus').waitFor()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  return page
}

export async function decoded(page, i) {
  const row = page.locator(`[data-row="recent:g${i}"]`)
  await row.locator('.tile:focus').waitFor()
  const images = row.locator('.tile img[src^="blob:"]')
  await images.nth(columns - 1).waitFor()
  return images.evaluateAll(nodes => Promise.all(nodes.map(async image => {
    await image.decode()
    return image.src
  })))
}
