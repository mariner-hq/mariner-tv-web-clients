import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, server, withSession } from './fixtures.mjs'
import { home, movie, respond } from './catalog.mjs'

await test('a stalled catalog request frees its connection and Retry loads fresh data', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await withSession(page)
  await page.getByText('Refresh').waitFor()
  await page.clock.install()
  const held = Promise.withResolvers()
  await page.route(`${server}/api/v1/home`, route => { held.resolve(route) }, { times: 1 })
  await page.getByText('Refresh').click()
  const route = await held.promise
  const cancelled = page.waitForEvent('requestfailed', request => request === route.request())
  await page.clock.fastForward(16000)
  await cancelled
  await page.getByText('Try again').click()
  await page.getByText('Refresh').waitFor()
  assert.equal(await page.getByRole('alert').count(), 0)
})

await test('sign-out overwrites a retained token when removal and remote logout fail', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await withSession(page)
  await page.locator('#viewer').click()
  await page.evaluate(() => { globalThis.Storage.prototype.removeItem = () => { throw Error('unavailable') } })
  await page.route(`${server}/api/v1/auth/logout`, route => route.abort())
  await page.getByText('Sign out').click()
  await page.getByLabel('Username').waitFor()
  assert.ok(!await page.evaluate(() => JSON.stringify(globalThis.localStorage).includes('test-token')))
  await page.reload()
  await page.getByLabel('Username').waitFor()
})

await test('a TV with read-only storage and unreachable logout warns about automatic sign-in', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await withSession(page)
  await page.locator('#viewer').click()
  await page.evaluate(() => {
    const storage = globalThis.Storage.prototype
    storage.removeItem = storage.setItem = () => { throw Error('read only') }
  })
  await page.route(`${server}/api/v1/auth/logout`, route => route.abort())
  await page.getByText('Sign out').click()
  await page.getByText(/This TV may sign in again/).waitFor()
  assert.equal(await page.locator('#viewer').count(), 0)
})

await test('a favorite committed after a second detail read invalidates that read', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  let favorited = false
  await page.route(`${server}/api/v1/items/m`, route => route.fulfill({ json: movie({ favorited }) }))
  const held = Promise.withResolvers()
  await page.route(`${server}/api/v1/favorites/m`, route => { held.resolve(route) })
  await withSession(page)
  const open = async () => {
    await page.getByText('Details', { exact: true }).click()
    await page.locator('[data-key=favorite]').waitFor()
  }
  await open()
  await page.locator('[data-key=favorite]').click()
  const req = await held.promise
  await page.keyboard.press('Escape')
  await open()
  favorited = true
  await req.fulfill({ status: 204 })
  await page.keyboard.press('Escape')
  await open()
  assert.equal(await page.locator('[data-key=favorite]').getAttribute('aria-pressed'), 'true')
})

await test('Home has a direct Watch Together entry and remembers focus on return', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'parties', [])
  await withSession(page)
  const button = page.locator('nav').getByRole('button', { name: 'Watch Together' })
  await button.click()
  await page.locator('main.party').waitFor()
  await page.keyboard.press('Escape')
  await button.and(page.locator(':focus')).waitFor()
})
