import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, movie, respond, season, show } from './catalog.mjs'
import { screen, server, withSession } from './fixtures.mjs'

const poster = '/api/v1/shows/tv/images/poster'
const broken = '/api/v1/items/m/images/backdrop'

await test('resolved episodes skip parent requests and portrait art stays uncropped in the spotlight', async t => {
  const page = await screen(t)
  const episode = { season_id: 's1', art_chain_resolved: true, position_seconds: 45, duration_seconds: 120 }
  await respond(page, 'home', home({ continue_watching: [
    movie({ ...episode, poster_url: poster }), movie({ ...episode, id: 'n', title: 'Night Sky' }),
  ] }))
  let parents = 0
  await page.route(`${server}/api/v1/seasons/s1`, route => {
    parents++
    return route.abort()
  })
  await page.route(`${server}${poster}`, route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="150"/>',
  }))
  await withSession(page)
  const hero = page.locator('.backdrop.vertical')
  await hero.waitFor()
  assert.equal(await hero.evaluate(el => globalThis.getComputedStyle(el).objectFit), 'contain')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  await page.getByRole('heading', { name: 'Night Sky' }).waitFor()
  await page.locator('.backdrop.missing[src="logo.svg"]').waitFor()
  assert.equal(parents, 0)
})

for (const mode of ['missing episode', 'failed backdrop', 'corrupt backdrop']) {
  await test(`${mode} uses available artwork instead of the logo`, async t => {
    const page = await screen(t)
    const episode = mode === 'missing episode'
    const media = episode ? { season_id: 's1', art_chain_resolved: false } : { backdrop_url: broken, poster_url: poster }
    const item = movie({ ...media, position_seconds: 45, duration_seconds: 120 })
    await respond(page, 'home', home({ continue_watching: [item] }))
    let parents = 0
    await page.route(`${server}/api/v1/seasons/s1`, route => {
      parents++
      return route.fulfill({ json: { season: season(), show: show() } })
    })
    await respond(page, 'shows/tv', { show: { ...show(), poster_url: poster }, seasons: [season()] })
    await page.route(`${server}${broken}`, route => route.fulfill(mode === 'failed backdrop'
      ? { status: 404 } : { contentType: 'image/png', body: 'invalid' }))
    let loads = 0
    await page.route(`${server}${poster}`, route => {
      loads++
      assert.equal(route.request().headers().authorization, 'Bearer test-token')
      return route.fulfill({ path: 'platforms/webos/icon.png', contentType: 'image/png' })
    })
    await withSession(page)
    await page.waitForFunction(() => ['.backdrop', '.poster'].every(selector => {
      const image = globalThis.document.querySelector(selector)
      return image?.src.startsWith('blob:') && image.naturalWidth > 0
    }), undefined, { timeout: 1800 })
    assert.equal(parents, episode ? 1 : 0)
    assert.equal(loads, 1)
  })
}
