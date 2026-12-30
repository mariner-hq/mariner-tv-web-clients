import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, listing, movie, respond, season, show } from './catalog.mjs'
import { screen, server, withSession } from './fixtures.mjs'

const poster = '/api/v1/shows/tv/images/poster'
const broken = '/api/v1/items/m/images/backdrop'

for (const status of [400, 404, 503, 403]) {
  await test(`thumbnail HTTP ${status} respects image access and bounds original fallback`, async t => {
    const page = await screen(t)
    const requests = []
    await respond(page, 'home', home({ continue_watching: [movie({
      position_seconds: 45, duration_seconds: 120, poster_url: poster,
    })] }))
    await page.route(`${server}${poster}*`, route => {
      const request = route.request()
      assert.equal(request.headers().authorization, 'Bearer test-token')
      requests.push(request.url().slice(server.length))
      if (request.url().endsWith('?size=thumb')) return route.fulfill({ status })
      return route.fulfill({ path: 'platforms/webos/icon.png', contentType: 'image/png' })
    })
    await withSession(page)
    await page.locator(status === 403 ? '.backdrop.missing' : '.backdrop[src^="blob:"]').waitFor()
    assert.deepEqual(requests, [`${poster}?size=thumb`, ...status === 403 ? [] : [poster]])
  })
}

await test('a late image on a TV without cancellation cannot replace the focused widescreen art', async t => {
  const page = await screen(t)
  await page.addInitScript(() => { globalThis.AbortController = undefined })
  const items = Array.from({ length: 10 }, (_, i) => movie({
    id: `m${i}`, title: `Film ${i}`, position_seconds: 45, duration_seconds: 120,
    backdrop_url: `/api/v1/items/m${i}/images/backdrop`,
  }))
  await respond(page, 'home', home({ continue_watching: items }))
  const pending = Promise.withResolvers()
  await page.route(`${server}/api/v1/items/*/images/backdrop`, route => {
    if (route.request().url().includes('/m0/')) return pending.resolve(route)
    return route.fulfill({
      contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"/>',
    })
  })
  await withSession(page)
  await page.locator('[data-key=play]:focus').waitFor()
  const old = await pending.promise
  await page.keyboard.press('ArrowDown')
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight')
  await page.getByRole('heading', { name: 'Film 8' }).waitFor()
  await page.waitForFunction(() => {
    const doc = globalThis.document
    const image = doc.querySelector('.backdrop')
    return image.naturalWidth === 1920 && image.src === doc.querySelector('.tile:focus img').src
  })
  const hero = page.locator('.backdrop')
  const src = await hero.getAttribute('src')
  const finished = page.waitForEvent('requestfinished', request => request === old.request())
  await old.fulfill({ path: 'platforms/webos/icon.png', contentType: 'image/png' })
  await finished
  await hero.evaluate(image => image.decode())
  assert.equal(await hero.getAttribute('src'), src)
  assert.equal(await hero.evaluate(image => image.naturalWidth), 1920)
})

await test('legacy TVs load visible posters and reuse them after scrolling a large library', async t => {
  const page = await screen(t)
  await page.addInitScript(() => {
    globalThis.IntersectionObserver = globalThis.AbortController = undefined
  })
  await respond(page, 'home', home())
  const films = Array.from({ length: 24 }, (_, i) => ({ kind: 'movie', item: movie({
    id: `m${i}`, title: `Film ${i}`, poster_url: `/api/v1/items/m${i}/images/poster`,
  }) }))
  await respond(page, 'libraries/films/items?*', listing(films, 0, 50000))
  const loads = []
  await page.route(`${server}/api/v1/items/*/images/poster`, route => {
    loads.push(route.request().url())
    return route.fulfill({ path: 'platforms/webos/icon.png', contentType: 'image/png' })
  })
  await withSession(page)
  await page.locator('[data-row=libraries] button').click()
  const first = page.locator('[data-key="item:m0"] .poster')
  const last = page.locator('[data-key="item:m18"] .poster')
  await page.locator('.tile:focus .poster[src^="blob:"]').waitFor()
  const src = await first.getAttribute('src')
  assert.equal(await last.getAttribute('src'), 'logo.svg')
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
  await page.locator('[data-key="item:m18"]:focus .poster[src^="blob:"]').waitFor()
  assert.equal(await first.getAttribute('src'), 'logo.svg')
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp')
  await page.locator('.tile:focus .poster[src^="blob:"]').waitFor()
  assert.equal(await first.getAttribute('src'), src)
  assert.equal(loads.filter(url => url.endsWith('/m0/images/poster')).length, 1)
})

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
