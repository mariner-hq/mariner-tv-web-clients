import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, movie, respond } from './catalog.mjs'
import { screen, withSession, packaged, server, user } from './fixtures.mjs'

await test('moving across Continue Watching previews the focused title and Up reaches its own controls', async t => {
  const page = await screen(t)
  const items = Array.from({ length: 8 }, (_, i) => movie({ id: `m${i}`, title: `Film ${i}`,
    position_seconds: 30 + i, duration_seconds: 180 }))
  await respond(page, 'home', home({ continue_watching: items }))
  await respond(page, 'items/m6', items[6])
  await withSession(page)
  await page.locator('[data-key=play]:focus').waitFor()
  await page.keyboard.press('ArrowDown')
  const initial = await page.locator('[data-row=continue]').boundingBox()
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
  await page.getByRole('heading', { name: 'Film 6' }).waitFor()
  assert.equal((await page.locator('[data-row=continue]').boundingBox()).y, initial.y)
  await page.keyboard.press('ArrowUp')
  assert.equal(await page.locator(':focus').innerText(), 'Resume')
  await page.keyboard.press('ArrowDown')
  await page.locator('[data-row=continue] [data-key="item:m6"]:focus').waitFor()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await page.locator('.detail').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-row=spotlight] [data-key="item:m6"]:focus').waitFor()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  await page.locator('nav [aria-current=page]:focus').waitFor()
})

for (const [platform, back] of [['webos', 461], ['tizen', 10009]]) {
  await test(`${platform} Spanish controls fit bright artwork and long summaries scroll and dismiss with Back`, async t => {
    const page = await screen(t, { locale: 'es-ES', viewport: { width: 1920, height: 1080 } })
    const title = 'El último viaje de la guardiana del faro en el fin del mundo'
    const item = movie({ title, overview: 'Una aventura en la costa. '.repeat(190),
      backdrop_url: '/api/v1/items/m/images/backdrop', position_seconds: 45, duration_seconds: 120 })
    await respond(page, 'home', home({ continue_watching: [item] }))
    await respond(page, 'items/m', item)
    await respond(page, 'items/m/playback-state', { position_seconds: 45, duration_seconds: 120, completed: false })
    await page.route(`${server}/api/v1/items/m/images/backdrop`, route => route.fulfill({
      contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="white"/></svg>',
    }))
    await page.route(`${server}/api/v1/auth/login`, route => route.fulfill({ json: { user: user(), token: 'test-token' } }))
    await page.goto(packaged(platform))
    await page.locator('#address').fill(server)
    await page.locator('[name=username]').fill('sam')
    await page.locator('[name=password]').fill('test-password')
    await page.keyboard.press('Enter')
    await page.locator('.backdrop[src^="blob:"]').waitFor()
    await page.locator('[data-key=restart]').waitFor()
    const tile = await page.locator('[data-row=continue] .tile').boundingBox()
    assert.ok(tile.y + tile.height < 1080 * .96)
    assert.equal(await page.evaluate(() => globalThis.document.body.scrollWidth), 1920)
    await page.getByText('Detalles', { exact: true }).click()
    await page.getByText('Más', { exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    await page.keyboard.press('ArrowDown')
    assert.ok(await dialog.locator('p').evaluate(p => p.scrollTop > 0))
    await page.evaluate(keyCode => globalThis.document.dispatchEvent(new globalThis.KeyboardEvent('keydown', { keyCode })), back)
    await page.locator('[data-key=expand]:focus').waitFor()
    assert.equal(await dialog.count(), 0)
  })
}
