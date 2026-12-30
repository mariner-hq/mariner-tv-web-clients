import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, server, withSession } from './fixtures.mjs'
import { home, films, movie, respond } from './catalog.mjs'

for (const worker of [true, false]) {
await test(`deep Home rows reuse small posters on reversal (worker: ${worker})`, async t => {
  const page = await screen(t)
  await page.addInitScript(enabled => {
    if (!enabled) globalThis.Worker = undefined
    else globalThis.createImageBitmap = () => { throw Error('UI thread decode') }
  }, worker)
  const jpg = await page.evaluate(() => {
    const canvas = globalThis.document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 1800
    return canvas.toDataURL('image/jpeg').split(',')[1]
  })
  const recently_added = Array.from({ length: 7 }, (_, i) => ({
    library: { ...films(), id: `g${i}` },
    recently_added: Array.from({ length: 6 }, (_, j) => ({ kind: 'movie', item: movie({
      id: `a${i}_${j}`, poster_url: `/api/v1/items/a${i}_${j}/images/poster`,
    }) })),
  }))
  await respond(page, 'home', home({ recently_added }))
  const reads = []
  await page.route(`${server}/api/v1/items/*/images/poster*`, route => {
    reads.push(route.request().url())
    return route.fulfill({ contentType: 'image/jpeg', body: globalThis.Buffer.from(jpg, 'base64') })
  })
  await withSession(page)
  await page.locator('[data-key=play]:focus').waitFor()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  for (const [step, i] of [0, 1, 2, 3, 4, 5, 6, 5, 4].entries()) {
    await page.keyboard.press(step < 7 ? 'ArrowDown' : 'ArrowUp')
    const image = page.locator(`[data-row="recent:g${i}"] .tile:focus img[src^="blob:"]`)
    await image.waitFor()
    await image.evaluate(node => node.decode())
  }
  assert.ok(await page.locator('.tile:focus img').evaluate(node => node.naturalWidth <= 420))
  assert.equal(reads.filter(url => url.includes('/a4_0/')).length, 1)
  assert.ok(reads.every(url => url.endsWith('/images/poster?size=thumb')))
})
}
