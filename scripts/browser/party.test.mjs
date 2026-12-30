import assert from 'node:assert/strict'
import { test } from 'node:test'
import { server } from './fixtures.mjs'
import { join, root, setup, timeline } from './party.mjs'

await test('create, ready, start, synchronize shared HLS and leave without ending it', async t => {
  const { page, log, detail } = await setup(t)
  await page.getByText('Details', { exact: true }).click()
  await page.locator('article').getByText('Watch Together').click()
  await page.getByText('Create party').click()
  await page.getByRole('button', { name: 'Ready' }).click()
  await page.getByText('Sam · Ready', { exact: false }).waitFor()
  assert.ok(await page.getByText('Start', { exact: true }).isDisabled())
  detail.seats.push({ user_id: 'friend', display_name: 'Alex', ready: true, connected: true })
  await page.evaluate(seats => globalThis.emit({ event: 'party.updated', state: 'lobby', seats }), detail.seats)
  await page.getByText('Start', { exact: true }).click()
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 0)
  assert.equal(await page.evaluate(() => globalThis.auth), 'Bearer test-token')
  const pause = page.waitForRequest(`${root}/group/control`)
  await page.getByText('Pause', { exact: true }).click()
  assert.deepEqual((await pause).postDataJSON(), { action: 'pause' })
  await page.evaluate(transport => globalThis.emit({ event: 'party.transport', transport }), timeline(false, 42))
  await page.waitForFunction(() => {
    const video = globalThis.document.querySelector('video')
    return video.paused && Math.abs(video.currentTime - 2) < 0.2
  })
  await page.getByText('Subtitles: Off').click()
  await page.getByRole('button', { name: 'en', exact: true }).click()
  await page.waitForFunction(() => globalThis.document.querySelector('video track')?.track.mode === 'showing')
  const seek = page.waitForRequest(`${root}/group/control`)
  await page.getByRole('button', { name: 'Forward 10 seconds' }).click()
  assert.deepEqual((await seek).postDataJSON(), { action: 'seek', position: 52 })
  const manifest = page.waitForRequest(`${server}/api/v1/hls/new/master.m3u8`)
  await page.evaluate(transport => globalThis.emit({ event: 'party.transport', transport }), timeline(true, 41, 'new'))
  await manifest
  const leave = page.waitForRequest(`${root}/group/leave`)
  await page.keyboard.press('Escape')
  assert.equal((await leave).method(), 'POST')
  await page.locator('[data-key=party]:focus').waitFor()
  assert.ok(await page.evaluate(() => globalThis.cancelled))
  assert.deepEqual(log, { starts: [], stops: [], saves: [] })
})

await test('join from Search, follow a remote start, send and receive chat, handle room end', async t => {
  const { page, detail } = await setup(t)
  await join(page)
  await page.getByRole('button', { name: 'Ready', disabled: false }).waitFor()
  detail.state = 'live'
  detail.transport = timeline(true)
  await page.evaluate(transport => globalThis.emit({ event: 'party.live', transport }), detail.transport)
  await page.getByRole('button', { name: 'Chat' }).click()
  const input = page.getByRole('textbox')
  await input.fill('Hello there')
  const chat = page.waitForRequest(`${root}/group/chat`)
  await page.keyboard.press('Enter')
  assert.deepEqual((await chat).postDataJSON(), { kind: 'text', body: 'Hello there' })
  await page.evaluate(() => globalThis.emit({
    event: 'party.chat', message: { id: 1, body: 'مرحبًا', display_name: 'Alex' },
  }))
  await page.getByRole('log').getByText(/مرحبًا/).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Chat' }).waitFor()
  await page.evaluate(() => globalThis.emit({ event: 'party.ended', reason: 'stream_failed' }))
  await page.getByText('Party ended').waitFor()
  assert.equal(await page.locator('video').count(), 0)
})

await test('an interrupted stream reconnects and restores the current party snapshot', async t => {
  const { page, detail } = await setup(t)
  await join(page)
  await page.getByRole('button', { name: 'Ready', disabled: false }).waitFor()
  await page.evaluate(() => globalThis.drop())
  await page.getByText('Reconnecting…').waitFor()
  detail.state = 'live'
  detail.transport = timeline(false)
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor()
  const leave = page.waitForRequest(`${root}/group/leave`)
  await page.getByText('Leave party').click()
  await leave
  await page.locator('[data-key=party]:focus').waitFor()
})

await test('remote chat reads history, sends a reaction and retains an unsent draft', async t => {
  const { page, detail } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(false)
  detail.recent_chat = Array.from({ length: 50 }, (_, id) => ({ id, display_name: 'Sam', body: `Message ${id}` }))
  await join(page)
  const trigger = page.getByRole('button', { name: 'Chat', exact: true })
  await trigger.click()
  await page.locator('dialog input:focus').fill('Still writing')
  const log = page.getByRole('log')
  const bottom = await log.evaluate(node => node.scrollTop)
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  assert.ok(await log.evaluate(node => node.scrollTop) < bottom)
  await page.keyboard.press('Enter')
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  const sent = page.waitForRequest(`${root}/group/chat`)
  await page.keyboard.press('Enter')
  assert.deepEqual((await sent).postDataJSON(), { kind: 'reaction', body: '🔥' })
  await page.evaluate(() => globalThis.emit({
    event: 'party.chat', message: { id: 50, kind: 'reaction', body: '🔥', display_name: 'Sam' },
  }))
  await log.getByText('🔥').waitFor()
  assert.equal(await log.locator('p').count(), 50)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Enter')
  assert.equal(await page.getByRole('textbox').inputValue(), 'Still writing')
})

await test('joining an already paused room seeks relative to its anchor and routes media keys to the room', async t => {
  const { page, detail } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(false, 42)
  await join(page)
  await page.waitForFunction(() => {
    const video = globalThis.document.querySelector('video')
    return video?.paused && video.readyState >= 2 && Math.abs(video.currentTime - 2) < 0.1
  })
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.getByRole('slider').inputValue(), '43')
  const seek = page.waitForRequest(`${root}/group/control`)
  await page.keyboard.press('Enter')
  assert.deepEqual((await seek).postDataJSON(), { action: 'seek', position: 43 })
  assert.equal(await page.getByRole('slider').inputValue(), '42')
  const play = page.waitForRequest(`${root}/group/control`)
  await page.evaluate(() => globalThis.document.dispatchEvent(
    new globalThis.KeyboardEvent('keydown', { keyCode: 415 })))
  assert.deepEqual((await play).postDataJSON(), { action: 'play' })
  assert.ok(await page.locator('video').evaluate(video => video.paused))
  await page.evaluate(transport => globalThis.emit({ event: 'party.transport', transport }), timeline(true, 42))
  await page.waitForFunction(() => !globalThis.document.querySelector('video').paused)
})
