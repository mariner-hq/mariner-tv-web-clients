import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, withSession } from './fixtures.mjs'
import { home, respond, season, show } from './catalog.mjs'

await test('remote arrows reach the full show cast across page boundaries', async t => {
  const page = await screen(t)
  const series = { ...show(), title: 'The Assassins' }
  const cast = Array.from({ length: 13 }, (_, i) => ({
    id: `p${i}`, person_id: `p${i}`, name: i === 12 ? 'Kareem Abdulaziz' : `Actor ${i}`, billing_order: null,
  }))
  await respond(page, 'home', home({ featured: [{ kind: 'tv', show: series, episode_count: 30 }] }))
  await respond(page, 'shows/tv', { show: series, seasons: [season()], cast })
  await withSession(page)
  await page.getByText(series.title, { exact: true }).first().click()
  const rail = page.locator('[data-row=cast]')
  await rail.getByText('Actor 11').waitFor()
  assert.equal(await rail.locator('.tile').count(), 12)
  await rail.locator('.tile').last().focus()
  await page.keyboard.press('ArrowRight')
  assert.equal(await rail.locator(':focus').innerText(), 'Kareem Abdulaziz')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await rail.locator(':focus').innerText(), 'Actor 11')
  await rail.getByText('Next page').click()
  await rail.getByText('Kareem Abdulaziz').waitFor()
})
