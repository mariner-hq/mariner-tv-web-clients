import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browse, columns, decoded, rows } from './budget.mjs'

const snapshot = page => page.evaluate(() => globalThis.snapshot())

async function exit(page) {
  await page.locator('#viewer').click()
  await page.getByText('Sign out').click()
  await page.getByLabel('Username').waitFor()
  const after = await snapshot(page)
  assert.deepEqual(after.pending, [])
  assert.equal(after.urls, 0)
  assert.equal(after.workers, 0)
  return after
}

await test('rapid Home navigation keeps two download slots and cancels both on exit', async t => {
  const page = await browse(t, true)
  await page.keyboard.press('ArrowDown')
  await page.waitForFunction(() => globalThis.snapshot().pending.length >= 2)
  for (const key of ['ArrowDown', 'ArrowUp']) {
    for (let i = 1; i < rows - 1; i++) await page.keyboard.press(key)
    // Let Chrome observe the adjacent row before the final key.
    await page.locator('.tile:focus img[data-art]').waitFor()
    await page.keyboard.press(key)
    const target = key === 'ArrowDown' ? rows - 1 : 0
    await page.locator(`[data-row="recent:g${target}"] .tile:focus`).waitFor()
    await page.waitForFunction(() => {
      const { pending } = globalThis.snapshot()
      const active = [...globalThis.document.querySelectorAll('img[data-art]')].map(img => img.dataset.art)
      return globalThis.document.querySelector('.tile:focus img[data-art]') &&
         pending.length === 2 && pending.every(url => active.some(path => url.endsWith(`${path}?size=thumb`)))
    })
    // Both slots can legitimately belong to the still-visible adjacent row.
    // Free one and require the focused poster to get the next slot.
    const focused = `/a${target}_0/`
    const { pending } = await snapshot(page)
    if (!pending.some(url => url.includes(focused))) {
      await page.evaluate(url => globalThis.interruptPoster(url), pending[0])
    }
    await page.waitForFunction(path => {
      const { pending } = globalThis.snapshot()
      return pending.length === 2 && pending.some(url => url.includes(path))
    }, focused)
  }
  const before = await snapshot(page)
  assert.ok(before.started > 2, 'obsolete downloads freed slots for later rows')
  assert.equal(before.peak, 2)
  assert.equal((await exit(page)).started, before.started)
})

await test('Home trims the cache, reuses decoded posters on reversal and releases viewer resources', async t => {
  const page = await browse(t)
  const posters = []
  for (let i = 0; i < rows; i++) {
    await page.keyboard.press('ArrowDown')
    posters.push(await decoded(page, i))
  }
  assert.equal(new Set(posters.flat()).size, rows * columns)
  const before = await snapshot(page)
  assert.ok(before.urls <= 48, JSON.stringify(before))
  assert.equal(before.workers, 1)
  assert.equal(before.spawned, 1)
  for (let i = rows - 2; i >= rows - 5; i--) {
    await page.keyboard.press('ArrowUp')
    assert.deepEqual(await decoded(page, i), posters[i])
  }
  assert.deepEqual(await snapshot(page), before)
  const after = await exit(page)
  assert.equal(after.created, before.created)
  assert.equal(after.spawned, 1)
})
