import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, withSession } from './fixtures.mjs'
import { home, respond } from './catalog.mjs'
import { player } from './playback.mjs'

await test('solo and room playback reuse one deferred theater after a failed first load', async t => {
  const { page, log } = await player(t)
  await respond(page, 'parties', [])
  assert.equal(await page.evaluate(() => !!globalThis.MarinerTheater), false)
  await page.route('**/Theater.js', route => route.abort(), { times: 1 })
  await page.keyboard.press('Enter')
  await page.locator('[data-row=retry] button:focus').waitFor()
  assert.equal(log.starts.length, 0)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  await page.evaluate(() => { globalThis.first = globalThis.MarinerTheater })
  await page.keyboard.press('Escape')
  await page.locator('#watch-party').click()
  await page.getByText('No parties available').waitFor()
  assert.ok(await page.evaluate(() => globalThis.first && globalThis.first === globalThis.MarinerTheater))
})

await test('restoring a session skips sign-in and only loads the styles needed for Home', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await withSession(page)
  await page.locator('#viewer').waitFor()
  await page.reload()
  await page.locator('#viewer').waitFor()
  assert.equal(await page.evaluate(() => !!globalThis.MarinerSignIn), false)
  assert.equal(await page.locator('link[rel=stylesheet]').count(), 1)
})

await test('a failed room stylesheet can be retried without running its script twice', async t => {
  const page = await screen(t)
  await page.addInitScript(() => {
    const head = globalThis.HTMLHeadElement.prototype
    const insert = head.insertBefore
    head.insertBefore = function (node, reference) {
      if (node.href?.endsWith('/Theater.css')) {
        head.insertBefore = insert
        node.href = 'missing.css'
      }
      return insert.call(this, node, reference)
    }
  })
  await respond(page, 'home', home())
  await respond(page, 'parties', [])
  await withSession(page)
  await page.locator('#watch-party').click()
  await page.locator('[data-row=retry] button:focus').waitFor()
  await page.waitForFunction(() => !!globalThis.MarinerParty)
  await page.evaluate(() => { globalThis.first = globalThis.MarinerParty })
  await page.keyboard.press('Enter')
  await page.getByText('No parties available').waitFor()
  assert.ok(await page.evaluate(() => globalThis.first === globalThis.MarinerParty))
  assert.equal(await page.locator('link[href="Theater.css"]').count(), 1)
})
