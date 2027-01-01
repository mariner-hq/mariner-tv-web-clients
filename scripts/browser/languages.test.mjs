import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { respond } from './catalog.mjs'
import { player } from './playback.mjs'

for (const language of ['ar', 'pt', 'de', 'fr', 'es']) {
  await test(`${language} profile localizes Home, directional focus and deferred player controls`, async t => {
    const { page } = await player(t, 120, language === 'ar' ? 'tizen' : 'webos')
    const labels = JSON.parse(await readFile(`apps/tv/locales/${language}.json`, 'utf8'))
    await respond(page, 'me/preferences', { preferences: [{ key: 'interface.language', value: language }] })
    await page.reload()
    await page.locator(`html[lang=${language}] [data-key=play]:focus`).waitFor()
    await page.getByText(labels.main.resume, { exact: true }).waitFor()
    assert.equal(await page.locator('nav [aria-current]').innerText(), labels.main.home)
    await page.keyboard.press(language === 'ar' ? 'ArrowLeft' : 'ArrowRight')
    await page.locator('[data-key=restart]:focus').waitFor()
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: labels.main.pause, exact: true }).waitFor()
    await page.getByRole('button', { name: labels.player.back }).waitFor()
    assert.equal(await page.evaluate(() => globalThis.document.body.scrollWidth), 1280)
  })
}
