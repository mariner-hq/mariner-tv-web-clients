import { test } from 'node:test'
import { browse, decoded, rows } from './budget.mjs'

await test('sample Home animation frame intervals', async t => {
  const page = await browse(t)
  await page.keyboard.press('ArrowDown')
  await decoded(page, 0)
  t.diagnostic(await page.evaluate(() => globalThis.navigator.userAgent))
  for (let pass = 0; pass <= 5; pass++) {
    await page.evaluate(() => new Promise(resolve => {
      const times = []
      function sample(time) {
        times.push(time)
        const id = globalThis.requestAnimationFrame(sample)
        globalThis.stopSampling = () => {
          globalThis.cancelAnimationFrame(id)
          return times.slice(1).map((value, i) => value - times[i])
        }
        resolve()
      }
      globalThis.requestAnimationFrame(sample)
    }))
    for (const key of ['ArrowDown', 'ArrowUp']) {
      for (let i = 1; i < rows; i++) {
        await page.keyboard.press(key)
        await page.evaluate(() => new Promise(resolve => {
          globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))
        }))
      }
      await decoded(page, key === 'ArrowDown' ? rows - 1 : 0)
    }
    const gaps = (await page.evaluate(() => globalThis.stopSampling())).sort((a, b) => a - b)
    const ms = p => gaps[Math.ceil(gaps.length * p) - 1].toFixed(1)
    if (pass) t.diagnostic(`pass ${pass}: n=${gaps.length}, median=${ms(.5)} ms, p95=${ms(.95)} ms, max=${ms(1)} ms`)
  }
})
