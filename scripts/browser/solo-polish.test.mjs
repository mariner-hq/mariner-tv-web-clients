import assert from 'node:assert/strict'
import { test } from 'node:test'
import { respond } from './catalog.mjs'
import { finish, player } from './playback.mjs'

async function safe(page) {
  const boxes = await page.locator('.solo-heading h1, .solo-chapter, .hud button:visible, .timeline').evaluateAll(nodes =>
    nodes.map(node => {
      const { left, right, top, bottom } = node.getBoundingClientRect()
      return left >= globalThis.innerWidth * .05 && right <= globalThis.innerWidth * .95 &&
        top >= globalThis.innerHeight * .05 && bottom <= globalThis.innerHeight * .95
    }))
  assert.ok(boxes.length > 2 && boxes.every(Boolean))
}

for (const language of ['en', 'fr', 'es', 'de', 'pt', 'ar']) {
  await test(`${language}: solo chapter context and transport fit at 720p and 1080p`, async t => {
    const { page, log } = await player(t)
    const title = 'Midnight · ليل · '.repeat(24)
    await respond(page, 'items/m/markers', { markers: [
      { kind: 'chapter', start_seconds: 0 }, { kind: 'chapter', start_seconds: 42, title },
    ] })
    await respond(page, 'me/preferences', { preferences: [{ key: 'interface.language', value: language }] })
    await page.reload()
    await page.locator(`html[lang=${language}] [data-key=play]:focus`).waitFor()
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .55)
    await page.keyboard.press('Space')
    await page.locator('.solo-chapter').getByText('2 / 2').waitFor()
    assert.equal(await page.locator('.solo-chapter bdi').textContent(), title.trim())
    const buffered = await page.locator('.hud').evaluate(node => parseFloat(node.style.getPropertyValue('--buffered')))
    assert.ok(buffered > 40 && buffered < 43)
    await safe(page)
    await page.setViewportSize({ width: 1920, height: 1080 })
    await safe(page)
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Home')
    await page.locator('.seek-preview').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('.transport:focus').waitFor()
    assert.equal(log.starts.length, 1)
  })
}

await test('a buffered decoder seek shows the target without reporting a network wait', async t => {
  const { page, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  const video = page.locator('video')
  await video.evaluate(media => { media.currentTime = 2 })
  await page.waitForFunction(() => !globalThis.document.querySelector('video').seeking)
  await video.evaluate(media => {
    Object.defineProperty(media, 'seeking', { value: true, configurable: true })
    media.dispatchEvent(new globalThis.Event('waiting'))
  })
  await page.getByRole('status').getByText('0:47').waitFor()
  await video.evaluate(media => {
    Reflect.deleteProperty(media, 'seeking')
    media.dispatchEvent(new globalThis.Event('timeupdate'))
  })
  await page.getByText('Speed: 1×').click()
  assert.equal(await page.locator('.port-light').count(), 0)
  await video.dispatchEvent('canplay')
  await page.getByRole('status').waitFor({ state: 'hidden' })
  assert.equal(log.starts.length, 1)
})

await test('a stalled reader offers recovery without replacing playback or taking focus', async t => {
  const { page, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  await page.keyboard.press('Space')
  const video = page.locator('video')
  await video.dispatchEvent('waiting')
  const loader = page.getByRole('status', { name: 'Loading…' })
  const box = await loader.boundingBox()
  const { width, height } = page.viewportSize()
  assert.ok(Math.abs(box.x + box.width / 2 - width / 2) < 1)
  assert.ok(Math.abs(box.y + box.height / 2 - height / 2) < 1)
  assert.equal(await loader.innerText(), '')
  const retry = page.getByRole('button', { name: 'Try again' })
  assert.equal(await retry.count(), 0)
  await retry.waitFor({ timeout: 10000 })
  assert.equal(log.starts.length, 1)
  assert.equal(await page.locator('button:focus').getAttribute('aria-label'), 'Play')
  await retry.focus()
  await video.dispatchEvent('canplay')
  await page.locator('.transport:focus').waitFor()
  assert.equal(await retry.count(), 0)
  assert.equal(log.starts.length, 1)
})

await test('the end card retains the finished title without a following episode', async t => {
  const { page } = await player(t, 50)
  await page.route('**/items/m/next-up', route => route.fulfill({ status: 204 }))
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  const title = await page.locator('.solo-heading h1').innerText()
  await page.locator('video').evaluate(video => { video.currentTime = 4.7 })
  await page.locator('.finish button:focus').waitFor()
  assert.equal(await page.locator('.finish h1').innerText(), title)
  assert.equal(await page.locator('.finish button:focus').innerText(), 'Start over')
})

await test('the next episode meter fills as the profile countdown decreases', async t => {
  const { page } = await finish(t, true, 50, 'stay', 4)
  const meter = page.getByRole('progressbar', { name: 'Starts in' })
  await page.getByText(/Starts in 4 s/).waitFor()
  assert.equal(await meter.evaluate(el => el.value), 0)
  assert.equal(await meter.evaluate(el => el.max), 4)
  await page.getByText(/Starts in 3 s/).waitFor()
  assert.equal(await meter.evaluate(el => el.value), 1)
  await page.keyboard.press('Escape')
  await meter.waitFor({ state: 'hidden' })
})

await test('Back removes the autoplay meter and a held Select cannot start the next episode', async t => {
  const { page } = await finish(t, true)
  await page.getByRole('progressbar', { name: 'Starts in' }).waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await page.getByRole('progressbar').count(), 0)
  await page.locator('.finish button:focus').dispatchEvent('keydown', { keyCode: 13, repeat: true })
  assert.equal(await page.locator('.finish button:focus').innerText(), 'Next episode')
})
