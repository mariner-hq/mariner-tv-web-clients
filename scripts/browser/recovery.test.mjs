import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, server, signIn, user, withSession } from './fixtures.mjs'
import { home, respond } from './catalog.mjs'

await test('refresh keeps visible cards and retry recovers focus after a malformed feed', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await withSession(page)
  await page.getByText('Refresh').waitFor()
  await page.route(`${server}/api/v1/home`, route => route.fulfill({ json: {} }), { times: 1 })
  await page.getByText('Refresh').click()
  await page.getByRole('alert').waitFor()
  assert.equal(await page.locator('[data-row=continue] .tile').count(), 2)
  assert.equal(await page.locator('[data-row=libraries] .tile').count(), 1)
  assert.equal(await page.locator(':focus').textContent(), 'Try again')
  await page.keyboard.press('Enter')
  await page.locator('[data-row=spotlight] :focus').waitFor()
  assert.equal(await page.getByRole('alert').count(), 0)
})

await test('an expired viewer cannot leave their catalog visible', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await withSession(page)
  await page.getByText('Refresh').waitFor()
  await page.route(`${server}/api/v1/home`, route => route.fulfill({ status: 401 }))
  await page.getByText('Refresh').click()
  await page.getByText(/session expired/).waitFor()
  assert.equal(await page.locator('.tile').count(), 0)
  assert.equal(await page.evaluate(() => globalThis.localStorage.length), 0)
})

await test('a previous viewer’s late response cannot interrupt the next account', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  const { promise, resolve } = Promise.withResolvers()
  await page.route(`${server}/api/v1/libraries`, resolve)
  await withSession(page)
  await page.getByRole('button', { name: 'Libraries' }).click()
  const late = await promise
  await page.locator('#viewer').click()
  await page.getByText('Sign out').click()
  await page.getByLabel('Username').waitFor()
  await page.route(`${server}/api/v1/auth/login`, route => route.fulfill({
    json: { user: { ...user(), id: 'second', profile: { id: 'second', display_name: 'Jo' } }, token: 'other' },
  }))
  await page.route(`${server}/api/v1/home`, route => route.fulfill({ json: home() }))
  await signIn(page)
  await page.locator('.tile').first().waitFor()
  const completed = page.waitForEvent('requestfinished', request => request.url().endsWith('/libraries'))
  await late.fulfill({ status: 401 })
  await completed
  await page.getByText('Jo', { exact: true }).click()
  await page.getByText('Sign out').waitFor()
})
