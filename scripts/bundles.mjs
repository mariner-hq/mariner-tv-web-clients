import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { screens, startup } from './screens.mjs'

// esbuild's spread helper captures this ES2017 built-in before app startup.
const legacy = await readFile('platforms/legacy.js', 'utf8')
const worker = await build({ entryPoints: ['apps/tv/posterWorker.ts'], write: false, minify: true, target: 'chrome53' })

export async function bundles(outdir, sourcemap = false) {
  const options = {
    bundle: true, outdir, sourcemap,
    minify: true, charset: 'utf8', target: 'chrome53', external: ['./fonts/*', './logo.svg', './port.svg'],
    tsconfigRaw: { compilerOptions: { jsx: 'react', jsxFactory: 'h', jsxFragmentFactory: 'Fragment' } },
    inject: ['scripts/preact.mjs'],
  }
  await build({ ...options, globalName: 'MarinerShell', banner: { js: legacy },
    define: { POSTER_WORKER: JSON.stringify(worker.outputFiles[0].text) }, stdin: startup, entryNames: 'main' })
  await build({ ...options, entryPoints: {
    style: 'apps/tv/style.css', Account: 'apps/tv/account/screen.css', Discover: 'apps/tv/discovery/style.css',
    Theater: 'apps/tv/player/screen.css', Editor: 'apps/tv/browse/editor.css',
  } })
  await screens(options)
}
