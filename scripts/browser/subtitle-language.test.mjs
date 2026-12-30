import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, respond } from './catalog.mjs'
import { screen, server, withSession } from './fixtures.mjs'

for (const language of ['en', 'ar']) {
  await test(`${language}: choose subtitle language by remote, cancel a draft and explicitly save`, async t => {
    const page = await screen(t)
    const key = 'subtitles.preferred_language'
    await respond(page, 'home', home())
    await respond(page, 'me/preferences', { preferences: [
      { key: 'interface.language', value: language },
      { key, value: 'vi', hidden: false, source: 'profile' },
    ] })
    const writes = []
    await page.route(`${server}/api/v1/me/preferences/${key}`, route => {
      const { value } = route.request().postDataJSON()
      writes.push(value)
      return route.fulfill({ json: { key, value, applied: true, source: 'profile' } })
    })
    await withSession(page)
    await page.locator(`html[lang=${language}] #viewer`).click()
    const row = page.locator(`[data-row="${key}"]`)
    const trigger = row.locator('button[aria-haspopup=dialog]')
    await trigger.focus()
    const select = async () => {
      await page.keyboard.press('Enter')
      const dialog = page.locator('dialog[open]')
      const selected = dialog.locator('button[aria-pressed=true]:focus')
      await selected.getByText('Tiếng Việt').waitFor()
      const box = await selected.boundingBox()
      assert.ok(box.y + box.height <= 720 * .95)
      await page.keyboard.press(language === 'ar' ? 'ArrowRight' : 'ArrowLeft')
      await dialog.locator('button:focus').getByText('اردو').waitFor()
      await page.keyboard.press('Enter')
      await row.locator('button:focus output').getByText('اردو').waitFor()
    }
    await select()
    await page.keyboard.press('Escape')
    await trigger.getByText('Tiếng Việt').waitFor()
    assert.deepEqual(writes, [])
    await select()
    await row.locator('button[aria-disabled=false]').click()
    await row.locator('button[aria-disabled=true]').waitFor()
    assert.deepEqual(writes, ['ur'])
  })
}
