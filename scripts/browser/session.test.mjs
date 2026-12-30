import assert from 'node:assert/strict'
import { test } from 'node:test'
import { packaged, screen, server, signIn, withSession } from './fixtures.mjs'
import { home, respond } from './catalog.mjs'

await test('remembered sessions survive a transient outage and clear on expiry', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await withSession(page)
  await page.getByText('Sam', { exact: true }).waitFor()
  const saved = await page.evaluate(() => JSON.stringify(globalThis.localStorage))
  assert.ok(saved.includes('test-token') && !saved.includes('test-password'))
  await page.route(`${server}/api/v1/auth/me`, route => {
    assert.equal(route.request().headers().authorization, 'Bearer test-token')
    return route.fulfill({ status: 503 })
  }, { times: 1 })
  await page.reload()
  await page.getByText('Try again').click()
  await page.getByText('Sam', { exact: true }).waitFor()
  await page.route(`${server}/api/v1/auth/me`, route => route.fulfill({ status: 401 }))
  await page.reload()
  await page.getByText(/session expired/).waitFor()
  assert.equal(await page.evaluate(() => globalThis.localStorage.length), 0)
})

await test('switching accounts offline warns if the previous TV session cannot be removed', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await withSession(page)
  await page.locator('#viewer').waitFor()
  await page.route(`${server}/api/v1/auth/me`, route => route.abort())
  await page.reload()
  await page.getByText('Use another account').waitFor()
  await page.evaluate(() => {
    const storage = globalThis.Storage.prototype
    storage.removeItem = storage.setItem = () => undefined
  })
  await page.getByText('Use another account').click()
  await page.getByLabel('Username').waitFor()
  assert.match(await page.locator('form').innerText(), /This TV may sign in again/)
})

await test('a silently discarded session write does not promise automatic sign-in', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await page.addInitScript(() => { globalThis.Storage.prototype.setItem = () => undefined })
  await withSession(page)
  await page.locator('#viewer').waitFor()
  assert.match(await page.locator('main').innerText(), /Could not save your session/)
  await page.reload()
  await page.getByLabel('Username').waitFor()
})

await test('invalid server addresses stay local and invalid credentials remain editable', async t => {
  const page = await screen(t)
  await page.goto(packaged('browser'))
  await signIn(page, `${server}/path`)
  await page.getByText(/without a path/).waitFor()
  await page.route(`${server}/api/v1/auth/login`, route => route.fulfill({ status: 401 }))
  await page.getByLabel('Server address').fill(server)
  await page.getByText('Sign in', { exact: true }).click()
  await page.getByText(/Check your username/).waitFor()
  assert.equal(await page.evaluate(() => globalThis.localStorage.length), 0)
})

await test('Spanish device locale selects translated controls', async t => {
  const page = await screen(t, { locale: 'es-ES' })
  await page.goto(packaged('webos'))
  await page.getByText('Iniciar sesión', { exact: true }).waitFor()
})
