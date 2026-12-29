import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, server, user, packaged, withSession } from './fixtures.mjs'
import { respond, home } from './catalog.mjs'

for (const stay of [true, false]) {
await test(`TV login survives a relaunch only when remembered (stay: ${stay})`, async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'auth/me', user())
  await page.route(`${server}/api/v1/auth/login`, route => route.fulfill({ json: { user: user(), token: 'test-token' } }))
  await page.goto(packaged('webos'))
  await page.getByLabel('Server address').fill(server)
  await page.getByLabel('Username').fill('sam')
  await page.getByLabel('Password').fill('fixture-password')
  if (!stay) await page.getByRole('checkbox').uncheck()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.locator('#viewer').waitFor()
  const saved = await page.evaluate(() => JSON.stringify(globalThis.localStorage))
  assert.ok(!saved.includes('fixture-password'))
  assert.equal(saved.includes('test-token'), stay)
  await page.reload()
  await page.locator('#viewer,input').first().waitFor()
  assert.equal(await page.locator('#viewer').count(), Number(stay))
})
}

await test('webOS root Back asks before exiting', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await withSession(page, 'webos')
  await page.locator('[data-key=play]:focus').waitFor()
  const back = () => page.evaluate(() => globalThis.document.dispatchEvent(
    new globalThis.KeyboardEvent('keydown', { keyCode: 461, cancelable: true })))
  await back()
  assert.equal(await page.getByRole('dialog').count(), 1)
  await page.locator('#cancel-exit:focus').waitFor()
  await back()
  await page.locator('[data-key=play]:focus').waitFor()
  assert.equal(await page.getByRole('dialog').count(), 0)
})
