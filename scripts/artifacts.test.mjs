import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { validate, validatePayload } from './artifacts.mjs'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))

// Guards run before the build. Never read or mutate a developer's dist.
function fixture(t) {
  const dist = mkdtempSync(join(tmpdir(), 'mariner-artifacts-'))
  t.after(() => rmSync(dist, { recursive: true, force: true }))
  const dir = join(dist, 'browser')
  mkdirSync(dir)
  cpSync('apps/tv/fonts', join(dir, 'fonts'), { recursive: true })
  cpSync('apps/tv/account/avatars', join(dir, 'avatars'), { recursive: true })
  for (const [source, file] of [
    ['node_modules/preact/LICENSE', 'preact-license.txt'],
    ['node_modules/valibot/LICENSE.md', 'valibot-license.txt'],
    ['node_modules/hls.js/LICENSE', 'hls-license.txt'],
    ['platforms/hls-notices.txt', 'hls-notices.txt'],
    ['node_modules/hls.js/dist/hls.light.min.js', 'hls.js'],
    ['node_modules/qrcode-generator/dist/qrcode.js', 'qr.js'],
    ['platforms/qr-license.txt', 'qr-license.txt'],
    ['.github/assets/logo.svg', 'logo.svg'], ['apps/tv/port.svg', 'port.svg'],
    ['apps/tv/party/cinema.svg', 'cinema.svg'], ['LICENSE-APACHE', 'LICENSE-APACHE'], ['LICENSE-MIT', 'LICENSE-MIT'],
  ]) cpSync(source, join(dir, file))
  for (const name of ['Account', 'Discover', 'Editor', 'Pairing', 'MediaInfo', 'Party', 'Player', 'SignIn', 'Theater']) {
    writeFileSync(join(dir, `${name}.js`), `var Mariner${name}={};`)
  }
  writeFileSync(join(dir, 'main.js'), 'var MarinerShell={};')
  for (const name of ['style', 'Account', 'Discover', 'Editor', 'Theater']) {
    writeFileSync(join(dir, `${name}.css`), `.${name}{color:red}`)
  }
  for (const code of ['ar', 'de', 'es', 'fr', 'pt']) {
    const pack = JSON.parse(readFileSync(`apps/tv/locales/${code}.json`))
    writeFileSync(join(dir, `locale-${code}.js`), `window.MarinerLocales.${code}=${JSON.stringify(pack)};`)
  }
  for (const platform of ['tizen', 'webos', 'browser']) {
    const target = join(dist, platform)
    if (platform !== 'browser') {
      cpSync(dir, target, { recursive: true })
      cpSync(`platforms/${platform}`, target, { recursive: true })
    }
    writeFileSync(join(target, 'index.html'), `<html lang="en" data-platform="${platform}" data-version="${version}">
      <link rel="stylesheet" href="style.css"><script defer src="main.js"></script></html>`)
  }
  return dist
}

test('requires deferred assets and notices even when all targets omit the same file', t => {
  const dist = fixture(t)
  validate(dist)
  for (const file of ['Player.js', 'Theater.css', 'locale-fr.js', 'avatars/30-1.webp', 'preact-license.txt']) {
    const paths = ['browser', 'webos', 'tizen'].map(platform => join(dist, platform, file))
    const data = readFileSync(paths[0])
    for (const path of paths) rmSync(path)
    assert.throws(() => validate(dist), error => error.message.includes(file))
    for (const path of paths) writeFileSync(path, data)
  }
})

test('rejects stale builds, extra files, changed privileges and incorrect platform flags', t => {
  const dist = fixture(t)
  for (const [file, before, after] of [
    ['webos/Account.js', '{}', '{old:true}'],
    ['webos/appinfo.json', 'blue.mariner.tv', 'other'],
    ['webos/appinfo.json', 'true', 'false'],
    ['tizen/config.xml', `version="${version}"`, 'version="0.0.0"'],
    ['tizen/config.xml', 'tv.inputdevice', 'filesystem.read'],
    ['tizen/index.html', 'tizen', 'browser'],
  ]) {
    const path = join(dist, file)
    const original = readFileSync(path, 'utf8')
    writeFileSync(path, original.replace(before, after))
    assert.throws(() => validate(dist), error => error.message.includes(file.split('/')[0]))
    writeFileSync(path, original)
  }
  writeFileSync(join(dist, 'webos/.env'), 'dev')
  assert.throws(() => validate(dist), /Unexpected .*\.env/)
})

test('only accepts matching LG minifier output and unchanged non-script files', async t => {
  const dist = fixture(t)
  const app = join(dist, 'extracted')
  cpSync(join(dist, 'webos'), app, { recursive: true })
  const minify = code => ({ code: code.replace(/;$/, '') })
  const check = () => validatePayload(dist, app, minify)
  writeFileSync(join(app, 'main.js'), 'var MarinerShell={}')
  await check()
  writeFileSync(join(app, 'Player.js'), 'var MarinerPlayer=null')
  await assert.rejects(check, /Unexpected rewrite: .*Player.js/)
  cpSync(join(dist, 'webos/Player.js'), join(app, 'Player.js'))
  writeFileSync(join(app, 'Account.css'), 'changed')
  await assert.rejects(check, /Content mismatch: .*Account.css/)
})
