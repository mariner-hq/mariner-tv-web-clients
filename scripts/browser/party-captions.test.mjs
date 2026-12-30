import assert from 'node:assert/strict'
import { test } from 'node:test'
import { respond } from './catalog.mjs'
import { join, root, setup, timeline } from './party.mjs'

async function live(t, active = null) {
  const { page, detail, log } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(false)
  detail.transport.session.subtitle_track_id = active
  await respond(page, 'items/m/subtitles', [
    { id: 'bitmap', format: 'pgs', language: 'fr', burnable: true, servable: false },
    { id: 'cc', format: 'vtt', language: 'en', servable: true },
  ])
  await respond(page, 'me/preferences', { preferences: [
    { key: 'subtitles.default_mode', value: 'always' },
    { key: 'subtitles.preferred_language', value: 'fr' },
  ] })
  const commands = []
  page.on('request', request => {
    if (request.url() === `${root}/group/control`) commands.push(request.postDataJSON())
  })
  await join(page)
  await page.waitForFunction(() => globalThis.document.querySelector('video track')?.track.mode === 'showing')
  async function update(session, subtitle_track_id) {
    detail.transport = timeline(false, 40, session)
    detail.transport.session.subtitle_track_id = subtitle_track_id
    const manifest = page.waitForRequest(`**/${session}/master.m3u8`)
    await page.evaluate(transport => globalThis.emit({ event: 'party.transport', transport }), detail.transport)
    await manifest
  }
  return { page, commands, update, log }
}

await test('only explicit shared choices change party subtitles; the session confirms selection and clear', async t => {
  const { page, commands, update, log } = await live(t)
  const button = name => page.getByRole('button', { name, exact: true })
  const off = button('Subtitles for everyone: Off')
  const active = button('Subtitles for everyone: fr · Burned in')
  await off.click()
  assert.deepEqual(commands, [])
  const select = page.waitForRequest(`${root}/group/control`)
  await button('fr · Burned in · Subtitles for everyone').click()
  assert.deepEqual((await select).postDataJSON(), { action: 'set_subtitle', track_id: 'bitmap' })
  await off.waitFor()
  await update('burned', 'bitmap')
  await active.waitFor()
  await button('Subtitles: en · Only me').click()
  await button('Off').click()
  await button('Subtitles: Off · Only me').click()
  await button('en').click()
  await active.click()
  await page.locator('dialog button[aria-pressed=true]').filter({ hasText: 'fr' }).waitFor()
  assert.equal(commands.length, 1)
  const clear = page.waitForRequest(`${root}/group/control`)
  await button('Off · Subtitles for everyone').click()
  assert.deepEqual((await clear).postDataJSON(), { action: 'set_subtitle', track_id: null })
  await update('cleared', null)
  await off.waitFor()
  await button('Subtitles: en · Only me').waitFor()
  assert.equal(commands.length, 2)
  assert.deepEqual(log, { starts: [], stops: [], saves: [] })
})

await test('a rejected clear keeps the shared selection even when the track is missing locally', async t => {
  const { page, commands } = await live(t, 'missing')
  await page.route(`${root}/group/control`, route => route.fulfill({ status: 400 }))
  const active = page.getByText('Subtitles for everyone: Burned in')
  await active.click()
  await page.getByText('Off · Subtitles for everyone').click()
  await page.getByText('Could not save this change. Try again.').waitFor()
  await active.waitFor()
  assert.deepEqual(commands, [{ action: 'set_subtitle', track_id: null }])
})
