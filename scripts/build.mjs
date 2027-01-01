import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import console from 'node:console'
import { bundles } from './bundles.mjs'

const { version } = JSON.parse(await readFile('platforms/webos/appinfo.json', 'utf8'))
const manifest = await readFile('platforms/tizen/config.xml', 'utf8')
if (!/^\d+\.\d+\.\d+$/.test(version) || !manifest.includes(`version="${version}"`)) {
  throw Error('TV package versions must match')
}

for (const platform of ['browser', 'webos', 'tizen']) {
  const dir = `dist/${platform}`
  await rm(dir, { recursive: true, force: true })
  await mkdir(dir, { recursive: true })
  await cp('apps/tv/account/avatars', `${dir}/avatars`, { recursive: true })
  for (const code of ['es', 'fr', 'de', 'ar', 'pt']) {
    const pack = JSON.parse(await readFile(`apps/tv/locales/${code}.json`, 'utf8'))
    await writeFile(`${dir}/locale-${code}.js`, `window.MarinerLocales.${code}=${JSON.stringify(pack)};`)
  }
  if (platform !== 'browser') await cp(`platforms/${platform}`, dir, { recursive: true })
  await cp('apps/tv/fonts', `${dir}/fonts`, { recursive: true })
  await cp('LICENSE-MIT', `${dir}/LICENSE-MIT`)
  await cp('LICENSE-APACHE', `${dir}/LICENSE-APACHE`)
  await cp('node_modules/preact/LICENSE', `${dir}/preact-license.txt`)
  await cp('node_modules/valibot/LICENSE.md', `${dir}/valibot-license.txt`)
  // The light build rejects HEVC in MPEG-TS, including HDR streams.
  await cp('node_modules/hls.js/dist/hls.min.js', `${dir}/hls.js`)
  await cp('node_modules/hls.js/LICENSE', `${dir}/hls-license.txt`)
  await cp('platforms/hls-notices.txt', `${dir}/hls-notices.txt`)
  await cp('node_modules/qrcode-generator/dist/qrcode.js', `${dir}/qr.js`)
  await cp('platforms/qr-license.txt', `${dir}/qr-license.txt`)
  await cp('.github/assets/logo.svg', `${dir}/logo.svg`)
  await cp('apps/tv/party/cinema.svg', `${dir}/cinema.svg`)
  await cp('apps/tv/port.svg', `${dir}/port.svg`)
  await writeFile(`${dir}/index.html`, `<!doctype html>
<html lang="en" data-platform="${platform}" data-version="${version}">
<head><meta charset="utf-8"><title>Mariner</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src http: https:; worker-src blob:; media-src blob: https:; img-src 'self' blob:; object-src 'none'; base-uri 'none'">
<link rel="icon" href="logo.svg"><link rel="stylesheet" href="style.css">
<script defer src="main.js"></script></head><body></body></html>`)
  await bundles(dir)
  const { size } = await stat(`${dir}/main.js`)
  if (size > 100 * 1024) throw Error(`${platform}: review the 100 KiB startup budget`)
  const css = await stat(`${dir}/style.css`)
  if (css.size > 32 * 1024) throw Error(`${platform}: review the 32 KiB startup CSS budget`)
  console.log(`${platform}: ${size} bytes of JavaScript, ${css.size} bytes of CSS at startup`)
}
