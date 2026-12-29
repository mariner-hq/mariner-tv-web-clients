import assert from 'node:assert/strict'
import { test } from 'node:test'
import { packaged, screen, server, user } from './fixtures.mjs'
import { respond, home } from './catalog.mjs'

const start = `${server}/api/v1/auth/device/start`
const poll = `${server}/api/v1/auth/device/poll`
const challenge = () => ({
  user_code: 'MARN-2345', device_code: 'private-test-challenge', verification_uri: '/connect', interval: 1, expires_in: 300,
})

async function welcome(t) {
  const page = await screen(t)
  await page.goto(packaged('webos'))
  await page.getByLabel('Server address').fill(server)
  return { page, connect: () => page.getByText('Connect a device', { exact: true }).click() }
}

await test('TV pairing displays only the public code and persists the approved viewer', async t => {
  const { page, connect } = await welcome(t)
  await respond(page, 'home', home())
  await respond(page, 'auth/me', user())
  const data = challenge()
  await page.route(start, route => route.fulfill({ json: data }))
  let count = 0
  await page.route(poll, route => {
    assert.equal(route.request().method(), 'POST')
    assert.deepEqual(route.request().postDataJSON(), { device_code: data.device_code })
    assert.equal(route.request().headers().authorization, undefined)
    if (++count === 1) return route.fulfill({ status: 202 })
    return route.fulfill({ json: { user: user(), token: 'test-token' } })
  })
  await connect()
  await page.getByText(data.user_code).waitFor()
  await page.getByText(`${server}/connect`).waitFor()
  await page.locator('canvas:visible').waitFor()
  assert.ok(!(await page.content()).includes(data.device_code))
  await page.locator('#viewer').waitFor()
  assert.equal(count, 2)
  assert.ok(!(await page.evaluate(() => JSON.stringify(globalThis.localStorage))).includes(data.device_code))
  await page.reload()
  await page.locator('#viewer').waitFor()
})

await test('cancelling while approval is in flight revokes the late session', async t => {
  const { page, connect } = await welcome(t)
  await page.route(start, route => route.fulfill({ json: challenge() }))
  const pending = Promise.withResolvers()
  await page.route(poll, route => { pending.resolve(route) })
  await connect()
  const route = await pending.promise
  await page.keyboard.press('Escape')
  await page.getByLabel('Password').waitFor()
  const logout = page.waitForRequest(`${server}/api/v1/auth/logout`)
  await route.fulfill({ json: { user: user(), token: 'test-token' } })
  assert.equal((await logout).headers().authorization, 'Bearer test-token')
  assert.equal(await page.evaluate(() => globalThis.localStorage.length), 0)
})

await test('older servers keep password login and TV persistence choice after Back', async t => {
  const { page, connect } = await welcome(t)
  await page.getByRole('checkbox').uncheck()
  await connect()
  await page.getByRole('alert').filter({ hasText: /does not support/ }).waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await page.getByLabel('Server address').inputValue(), server)
  assert.equal(await page.getByRole('checkbox').isChecked(), false)
})

await test('expired codes disappear and a retry issues a fresh challenge', async t => {
  const { page, connect } = await welcome(t)
  await page.route(start, route => route.fulfill({ json: challenge() }))
  await page.route(start, route => route.fulfill({ json: { ...challenge(), user_code: 'ABCD-2345', expires_in: 1 } }), { times: 1 })
  await connect()
  await page.getByText('ABCD-2345').waitFor()
  await page.getByText(/no longer valid/).waitFor()
  assert.equal(await page.getByText('ABCD-2345').count(), 0)
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByText(challenge().user_code).waitFor()
})
