import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hold, join, root, setup, timeline } from './party.mjs'

async function live(t, playing = true) {
  const { page, detail } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(playing)
  detail.seats.push({ user_id: 'friend', display_name: 'Alex Lee', ready: true, connected: false })
  await page.clock.install()
  await join(page)
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.readyState >= 2)
  return page
}

function message(page, id, user_id = 'friend') {
  return page.evaluate(message => globalThis.emit({ event: 'party.chat', message }), {
    id, user_id, display_name: 'Alex Lee', kind: 'reaction', body: '🔥',
  })
}

await test('incoming reactions surface briefly over hidden controls and leave an unread badge until opened', async t => {
  const page = await live(t)
  const group = page.getByRole('group', { name: 'People' })
  await group.getByText('Away').waitFor()
  await group.getByText('AL', { exact: true }).waitFor()
  await page.clock.fastForward(3800)
  await group.waitFor({ state: 'hidden' })
  await message(page, 1)
  const notice = page.getByRole('status').filter({ hasText: 'Alex Lee' })
  await notice.getByRole('img', { name: 'Fire' }).waitFor()
  assert.equal(await page.getByRole('slider').count(), 0)
  await page.clock.fastForward(3800)
  await notice.waitFor({ state: 'hidden' })
  await page.keyboard.press('ArrowRight')
  await page.locator('[aria-label=Pause]:focus').waitFor()
  const chat = page.getByRole('button', { name: 'Chat', exact: true })
  assert.equal(await chat.getAttribute('aria-description'), '1')
  await chat.click()
  await page.clock.fastForward(4000)
  await page.locator('dialog input:focus').waitFor()
  await page.keyboard.press('Escape')
  await message(page, 2, 'viewer')
  assert.equal(await chat.getAttribute('aria-description'), '')
  assert.equal(await notice.count(), 0)
})

await test('hidden Select toggles playback once, even when focus was previously on Leave', async t => {
  const page = await live(t)
  const commands = []
  page.on('request', request => {
    if (request.url().endsWith('/control')) commands.push(request.postDataJSON())
  })
  await page.getByRole('button', { name: 'Leave party' }).focus()
  await page.clock.fastForward(3800)
  const pause = page.waitForRequest(`${root}/group/control`)
  await page.keyboard.press('Enter')
  await pause
  await page.locator('[aria-label=Pause]:focus').waitFor()
  await page.keyboard.press('ArrowUp')
  await page.clock.fastForward(3800)
  await page.locator('input[type=range]:focus').waitFor()
  assert.deepEqual(commands, [{ action: 'pause' }])
})

await test('closing and reopening the drawer during send keeps pending state and clears the delivered draft', async t => {
  const page = await live(t, false)
  const pending = await hold(page, `${root}/group/chat`)
  await page.getByRole('button', { name: 'Chat' }).click()
  const input = page.getByRole('textbox')
  await input.fill('Across the sea')
  await page.keyboard.press('Enter')
  const route = await pending()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Enter')
  assert.equal(await input.isEditable(), false)
  await route.fulfill({ status: 204 })
  await page.waitForFunction(() => globalThis.document.querySelector('dialog input')?.value === '')
  assert.ok(await input.isEditable())
})

await test('a small remote seek takes effect while playing without waiting for drift correction', async t => {
  const page = await live(t)
  await page.evaluate(() => {
    const video = globalThis.document.querySelector('video')
    video.playbackRate = 0
    globalThis.emit({ event: 'party.transport', transport: {
      playing: true, position_seconds: video.currentTime + 41.5,
      session: { session_id: 'shared', session_start_seconds: 40 },
    } })
    globalThis.target = video.currentTime + 1.4
  })
  await page.waitForFunction(() => globalThis.document.querySelector('video').currentTime >= globalThis.target,
    undefined, { timeout: 900 })
})
