import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { URL } from 'node:url'
import { packaged, screen } from './fixtures.mjs'
import { player } from './playback.mjs'

await test('session restore, playback and subtitles work without newer built-ins', async t => {
  const { page, log } = await player(t)
  await page.addInitScript(() => {
    const remove = (target, names) => {
      for (const name of names) delete target[name]
    }
    remove(Object, ['entries', 'values', 'getOwnPropertyDescriptors', 'fromEntries', 'hasOwn'])
    remove(Array.prototype, ['flat', 'flatMap', 'at'])
    remove(String.prototype, ['padStart', 'padEnd', 'replaceAll', 'matchAll'])
    remove(Promise.prototype, ['finally'])
    remove(globalThis, ['AbortController', 'IntersectionObserver', 'OffscreenCanvas', 'ResizeObserver',
      'queueMicrotask', 'structuredClone'])
  })
  await page.reload()
  await page.getByText('Resume', { exact: true }).click()
  await page.getByText('Pause', { exact: true }).click()
  await page.getByText('Subtitles: Off').click()
  await page.getByRole('button', { name: 'en', exact: true }).click()
  await page.waitForFunction(() => globalThis.document.querySelector('video track')?.track.mode === 'showing')
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  assert.deepEqual(log.stops, [log.starts[0].reader])
})

for (const [platform, locale] of [['webos', 'en-US'], ['tizen', 'ar']]) {
  await test(`${platform}: sign-in spacing survives without unprefixed logical CSS`, async t => {
    const page = await screen(t, { locale })
    const css = new URL('style.css', packaged(platform))
    const source = await readFile(css, 'utf8')
    await page.route(css.href, route => route.fulfill({
      contentType: 'text/css',
      body: source.replace(/(?:margin|padding)-inline-(?:start|end):[^;}]+/g, ''),
    }))
    await page.goto(packaged(platform))
    await page.locator('#address:focus').waitFor()
    const spacing = await page.locator('.welcome .mark').evaluate(mark => {
      const style = globalThis.getComputedStyle(mark)
      const header = globalThis.getComputedStyle(mark.closest('header'))
      const rtl = header.direction === 'rtl'
      return { rtl, margin: parseFloat(rtl ? style.marginLeft : style.marginRight),
        padding: parseFloat(rtl ? header.paddingLeft : header.paddingRight) }
    })
    assert.equal(spacing.rtl, locale === 'ar')
    assert.ok(spacing.margin > 10 && spacing.padding > 30, JSON.stringify(spacing))
  })
}
