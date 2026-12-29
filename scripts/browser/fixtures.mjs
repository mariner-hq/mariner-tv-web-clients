import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

export async function screen(t, options = {}) {
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options })
  // Later routes override this fallback. Never let a missing fixture depend on DNS.
  await page.route(`${server}/**`, route => route.fulfill({ status: 404 }))
  page.setDefaultTimeout(4000)
  page.on('pageerror', error => { throw error })
  return page
}

export function packaged(platform) {
  const target = platform === 'browser' && process.env.MARINER_TIZEN_APP ? 'tizen' : platform
  const directory = target === 'tizen' ? process.env.MARINER_TIZEN_APP : process.env.MARINER_WEBOS_APP
  return pathToFileURL(resolve(directory || `dist/${platform}`, 'index.html')).href
}
export const server = 'https://media.example.test'
export const user = () => ({ id: 'viewer', username: 'sam', profile: { id: 'profile', display_name: 'Sam' } })

export async function signIn(page, address = server) {
  const input = page.getByLabel('Server address')
  if (await input.isEnabled()) await input.fill(address)
  await page.getByLabel('Username').fill('sam')
  await page.getByLabel('Password').fill('test-password')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Sign in' }).click()
}

export async function withSession(page, platform = 'browser', viewer = user()) {
  await page.route(`${server}/api/v1/auth/login`, route => route.fulfill({ json: { user: viewer, token: 'test-token' } }))
  await page.route(`${server}/api/v1/auth/me`, route => route.fulfill({ json: viewer }))
  await page.route(`${server}/api/v1/auth/logout`, route => route.fulfill({ json: { status: 'logged_out' } }))
  await page.goto(packaged(platform))
  await signIn(page)
}
