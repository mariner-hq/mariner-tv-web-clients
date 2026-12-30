import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, withSession } from './fixtures.mjs'
import { home, movie, respond, season, show } from './catalog.mjs'

await test('one person retains distinct characters and crew jobs in server order', async t => {
  const page = await screen(t)
  const person = { person_id: 'p', name: 'Alex Rivera' }
  await respond(page, 'home', home())
  await respond(page, 'items/m', movie({
    cast: [
      { ...person, character_name: 'Keeper' },
      { person_id: 'q', name: 'Alex Rivera', character_name: 'Pilot' },
      { ...person, character_name: 'Narrator' },
      { ...person, character_name: 'Keeper' },
    ],
    crew: ['Writer', 'Director', 'Writer'].map(job => ({ ...person, job })),
  }))
  await withSession(page)
  await page.getByText('Details', { exact: true }).click()
  await page.locator('[data-row=cast]').waitFor()
  assert.deepEqual(await page.locator('[data-row=cast] small').allTextContents(), ['Keeper · Narrator', 'Pilot'])
  assert.deepEqual(await page.locator('[data-row=crew] small').allTextContents(), ['Writer · Director'])
})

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
