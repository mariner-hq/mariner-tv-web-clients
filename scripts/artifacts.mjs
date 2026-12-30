import assert from 'node:assert/strict'
import console from 'node:console'
import { readdirSync, readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative } from 'node:path'
import process from 'node:process'
import { Script } from 'node:vm'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const screens = ['Account', 'Discover', 'Editor', 'MediaInfo', 'Pairing', 'Party', 'Player', 'SignIn', 'Theater']
const styles = ['Account', 'Discover', 'Editor', 'Theater', 'style']
const languages = ['ar', 'de', 'es', 'fr', 'pt']
const copies = {
  'LICENSE-APACHE': 'LICENSE-APACHE',
  'LICENSE-MIT': 'LICENSE-MIT',
  'preact-license.txt': 'node_modules/preact/LICENSE',
  'valibot-license.txt': 'node_modules/valibot/LICENSE.md',
  'hls-license.txt': 'node_modules/hls.js/LICENSE',
  'hls-notices.txt': 'platforms/hls-notices.txt',
  'qr-license.txt': 'platforms/qr-license.txt',
  'hls.js': 'node_modules/hls.js/dist/hls.light.min.js',
  'qr.js': 'node_modules/qrcode-generator/dist/qrcode.js',
  'fonts/Inter-OFL.txt': 'apps/tv/fonts/Inter-OFL.txt',
  'fonts/inter-latin.woff2': 'apps/tv/fonts/inter-latin.woff2',
  'avatars/LICENSE-MIT': 'apps/tv/account/avatars/LICENSE-MIT',
  'logo.svg': '.github/assets/logo.svg',
  'port.svg': 'apps/tv/port.svg',
  'cinema.svg': 'apps/tv/party/cinema.svg',
}
for (let i = 1; i <= 39; i++) {
  const keys = [String(i)]
  if (i <= 30) keys.push(`${i}-1`)
  if (i <= 15 && i !== 11) keys.push(`${i}-2`)
  for (const key of keys) copies[`avatars/${key}.webp`] = `apps/tv/account/avatars/${key}.webp`
}

function inventory(dir, extra) {
  const expected = new Set([
    'index.html', 'main.js', 'avatars', 'fonts', ...Object.keys(copies), ...extra,
    ...screens.map(name => `${name}.js`), ...styles.map(name => `${name}.css`),
    ...languages.map(code => `locale-${code}.js`),
  ])
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name)
    const name = relative(dir, path)
    assert(expected.delete(name), `Unexpected ${path}`)
    if (name === 'avatars' || name === 'fonts') assert(entry.isDirectory(), path)
    else assert(entry.isFile(), path)
  }
  assert(!expected.size, `${dir} missing: ${[...expected].join(', ')}`)
}

function contents(path) {
  const data = readFileSync(path)
  assert(data.length, `Empty ${path}`)
  return data
}

function same(path, expected) {
  assert(contents(path).equals(expected), `Content mismatch: ${path}`)
}

function shell(dir, platform) {
  const html = contents(join(dir, 'index.html')).toString()
  const flag = `data-platform="${platform}"`
  assert(html.includes(`<html lang="en" ${flag} data-version="${version}">`), `${dir}: platform/version`)
  assert(html.includes('<script defer src="main.js"></script>'), `${dir}: startup script`)
  assert(html.includes('<link rel="stylesheet" href="style.css">'), `${dir}: startup CSS`)
  return html.replace(flag, 'data-platform="browser"')
}

function manifest(dir, platform) {
  const lg = platform === 'webos'
  const file = lg ? 'appinfo.json' : 'config.xml'
  inventory(dir, [file, 'icon.png'])
  same(join(dir, 'icon.png'), contents(`platforms/${platform}/icon.png`))
  const text = contents(join(dir, file)).toString()
  if (lg) {
    assert.deepEqual(JSON.parse(text), {
      id: 'blue.mariner.tv', version, vendor: 'Mariner', type: 'web', main: 'index.html',
      title: 'Mariner', icon: 'icon.png', resolution: '1920x1080', requiredACG: [],
      disableBackHistoryAPI: true,
    }, dir)
    return
  }
  // Pin the entire small manifest, including the complete privilege list.
  const expected = `<?xml version="1.0" encoding="UTF-8"?>
    <widget xmlns="http://www.w3.org/ns/widgets" xmlns:tizen="http://tizen.org/ns/widgets"
      id="https://mariner.blue/tv" version="${version}" viewmodes="maximized">
    <tizen:application id="MarinerTv1.Mariner" package="MarinerTv1" required_version="4.0"/>
    <content src="index.html"/>
    <icon src="icon.png"/>
    <name>Mariner</name>
    <access origin="*" subdomains="true"/>
    <tizen:privilege name="http://tizen.org/privilege/internet"/>
    <tizen:privilege name="http://tizen.org/privilege/tv.inputdevice"/>
    <tizen:profile name="tv-samsung"/>
    </widget>`
  const normalize = xml => xml.trim().replace(/\s+/g, ' ')
  assert.equal(normalize(text), normalize(expected), `${dir}: config.xml`)
}

function browserFiles(dir) {
  inventory(dir, [])
  const files = new Map()
  for (const [file, source] of Object.entries(copies)) {
    const data = contents(source)
    same(join(dir, file), data)
    files.set(file, data)
  }
  for (const name of styles) files.set(`${name}.css`, contents(join(dir, `${name}.css`)))
  for (const name of ['main', ...screens]) {
    const file = `${name}.js`
    const data = contents(join(dir, file))
    new Script(data.toString(), { filename: file })
    const global = name === 'main' ? 'MarinerShell' : `Mariner${name}`
    assert(data.includes(`var ${global}=`), `${file}: missing ${global}`)
    files.set(file, data)
  }
  for (const code of languages) {
    const file = `locale-${code}.js`
    const pack = JSON.parse(contents(`apps/tv/locales/${code}.json`))
    const data = contents(join(dir, file))
    assert.equal(data.toString(), `window.MarinerLocales.${code}=${JSON.stringify(pack)};`, file)
    files.set(file, data)
  }
  return files
}

export function validate(dist) {
  const browser = join(dist, 'browser')
  const files = browserFiles(browser)
  const html = shell(browser, 'browser')
  for (const platform of ['webos', 'tizen']) {
    const dir = join(dist, platform)
    manifest(dir, platform)
    assert.equal(shell(dir, platform), html, `${dir}: index.html`)
    for (const [file, data] of files) same(join(dir, file), data)
  }
}

// webOS CLI 3.2.6 uses its own Terser with default options for every script.
export async function validatePayload(dist, dir, minify) {
  manifest(dir, 'webos')
  const source = join(dist, 'webos')
  for (const file of readdirSync(source, { recursive: true })) {
    if (file === 'avatars' || file === 'fonts') continue
    const data = contents(join(source, file))
    const path = join(dir, file)
    const actual = contents(path)
    if (actual.equals(data)) continue
    assert(file.endsWith('.js'), `Content mismatch: ${path}`)
    const { code } = await minify(data.toString())
    assert(actual.toString() === code, `Unexpected rewrite: ${path}`)
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  assert(args.length === 0 || args.length === 2, 'Usage: node scripts/artifacts.mjs [WEBOS_APP_DIR ARES_PACKAGE_PATH]')
  validate('dist')
  if (args.length) {
    const { minify } = createRequire(realpathSync(args[1]))('terser')
    await validatePayload('dist', args[0], minify)
  }
  console.log(`Validated Mariner ${version} builds${args.length ? ' and extracted webOS app' : ''}`)
}
