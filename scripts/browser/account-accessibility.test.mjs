import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, respond } from './catalog.mjs'
import { screen, withSession } from './fixtures.mjs'

await test('screen readers can distinguish Save and Reset by preference while navigating drafts', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'me/preferences', { preferences: [
    { key: 'playback.autoplay_next', value: true, hidden: false, source: 'default' },
    { key: 'subtitles.prefer_forced', value: false, hidden: false, source: 'default' },
  ] })
  await withSession(page)
  await page.locator('#viewer').click()
  const button = name => page.getByRole('button', { name, exact: true })
  const save = button('Save: Autoplay next episode')
  await save.waitFor()
  assert.ok(await save.isDisabled())
  for (const key of ['ArrowDown', 'Enter', 'ArrowRight', 'ArrowRight']) await page.keyboard.press(key)
  await save.and(page.locator(':focus')).waitFor()
  assert.ok(await save.isEnabled())
  assert.ok(await button('Save: Prefer forced subtitles').isDisabled())
  await page.keyboard.press('Escape')
  await save.and(page.locator(':focus')).waitFor()
  assert.ok(await save.isDisabled())
  await page.keyboard.press('ArrowRight')
  await button('Reset: Autoplay next episode').and(page.locator(':focus')).waitFor()
  await page.keyboard.press('ArrowDown')
  await button('Reset: Prefer forced subtitles').and(page.locator(':focus')).waitFor()
})
