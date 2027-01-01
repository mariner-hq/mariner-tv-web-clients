import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, server, withSession } from './fixtures.mjs'
import { respond, home } from './catalog.mjs'

await test('Sessions protects this TV, confirms remote sign-out and keeps failed revocations retryable', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  const row = { last_seen_at: 1700000000, expires_at: 4000000000, is_current: false }
  const rows = [
    { ...row, id: 'me', device_label: 'webOS', is_current: true },
    { ...row, id: 'other', device_name: 'Office' },
    { ...row, id: 'old', device_label: 'Expired', expires_at: 20 },
  ]
  await respond(page, 'me/sessions', { items: rows.slice(0, 1), offset: 0, has_more: true })
  await respond(page, 'me/sessions?offset=1&limit=100', { items: rows.slice(1), offset: 1, has_more: false })
  let deletes = 0
  await page.route(`${server}/api/v1/me/sessions/*`, route => {
    assert.ok(route.request().url().endsWith('/other'))
    assert.equal(route.request().method(), 'DELETE')
    return route.fulfill({ status: ++deletes === 1 ? 503 : 204 })
  })
  await withSession(page)
  await page.locator('#viewer').click()
  await page.getByText('Sessions').click()
  const dialog = page.getByRole('dialog', { name: 'Sessions', exact: true })
  await dialog.getByText('This TV').waitFor()
  assert.equal(await dialog.getByText('Expired').count(), 0)
  const revoke = dialog.getByRole('button', { name: 'Sign out' })
  await revoke.click()
  await dialog.getByText('Cancel').waitFor()
  await page.keyboard.press('Escape')
  await dialog.getByText('This TV').waitFor()
  assert.equal(deletes, 0)
  await revoke.click()
  await revoke.click()
  await dialog.getByRole('alert').waitFor()
  await revoke.click()
  await dialog.getByText('This TV').waitFor()
  assert.equal(await revoke.count(), 0)
  await page.keyboard.press('Escape')
  await page.locator('button:focus').filter({ hasText: 'Sessions' }).waitFor()
})
