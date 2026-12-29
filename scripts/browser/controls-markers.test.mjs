import assert from 'node:assert/strict'
import { test } from 'node:test'
import { respond } from './catalog.mjs'
import { player } from './playback.mjs'

async function pauseAtResume(page) {
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  await page.keyboard.press('Space')
  await page.getByText('Play', { exact: true }).waitFor()
}

await test('Back cancels the chapter preview; long drawers page by remote without seeking', async t => {
  const { page, log } = await player(t)
  await respond(page, 'items/m/markers', { markers: Array.from({ length: 60 }, (_, i) => ({
    kind: 'chapter', start_seconds: i * 2, title: `Scene ${i}`,
  })) })
  await pauseAtResume(page)
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await page.locator('.seek-preview').getByText(/0:01 · Scene 0/).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.transport:focus').waitFor()
  assert.equal(await page.locator('.seek-preview').count(), 0)
  await page.getByRole('button', { name: 'Chapters' }).click()
  const focused = page.locator('dialog button:focus')
  await page.keyboard.press('ArrowRight')
  assert.ok(Number((await focused.innerText()).split('Scene ')[1]) > 23)
  await page.keyboard.press('End')
  assert.match(await focused.innerText(), /Scene 59/)
  assert.ok(await focused.evaluate(node => node.getBoundingClientRect().bottom < globalThis.innerHeight * .95))
  await page.keyboard.press('Escape')
  assert.equal(log.starts.length, 1)
  await page.getByRole('button', { name: 'Next episode' }).focus()
  await page.getByText('Night Sky', { exact: true }).waitFor()
})

await test('chapter drawer highlights the resumed chapter, restores focus and seeks in source time', async t => {
  const { page, log } = await player(t)
  await respond(page, 'items/m/markers', { markers: [
    { kind: 'chapter', start_seconds: 90, title: '  ' },
    { kind: 'chapter', start_seconds: 0, title: 'Dawn' },
    { kind: 'chapter', start_seconds: 120, title: 'Outside' },
    { kind: 'chapter', start_seconds: 35, end_seconds: null, title: 'Landfall' },
  ] })
  await pauseAtResume(page)
  await page.getByRole('button', { name: 'Chapters' }).click()
  const drawer = page.getByRole('dialog', { name: 'Chapters' })
  assert.deepEqual(await drawer.locator('.chapter-time').allTextContents(), ['0:00', '0:35', '1:30'])
  assert.match(await drawer.locator('button:focus[aria-pressed=true]').innerText(), /Landfall/)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.hud button:focus').innerText(), 'Chapters')
  assert.equal(log.starts.length, 1)
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  assert.match(await drawer.locator('button:focus').innerText(), /Chapter 3/)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 90])
  await page.keyboard.press('Escape')
})

await test('pending analysis can add Skip credits over a chapter without obscuring post-credit scenes', async t => {
  const { page, item, log } = await player(t)
  const markers = [
    { kind: 'chapter', start_seconds: 0, end_seconds: 120 },
    { kind: 'intro', start_seconds: 30, end_seconds: 150 },
    { kind: 'credits', start_seconds: 40, end_seconds: null },
  ]
  let requests = 0
  await page.route(`${item}/markers`, route => route.fulfill({ json: ++requests === 1
    ? { analysis_status: 'pending', markers }
    : { analysis_status: 'completed', markers: [...markers, { kind: 'credits', start_seconds: 40, end_seconds: 83 }] },
  }))
  await pauseAtResume(page)
  await page.getByRole('button', { name: 'Chapters' }).waitFor()
  assert.equal(await page.getByRole('button', { name: /^Skip/ }).count(), 0)
  await page.getByRole('button', { name: 'Skip credits' }).click({ timeout: 8000 })
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 83])
  assert.equal(await page.getByRole('button', { name: /^Skip/ }).count(), 0)
  await page.keyboard.press('Escape')
})
