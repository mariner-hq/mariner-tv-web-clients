import { bundles } from './bundles.mjs'
import { execFileSync } from 'node:child_process'
import console from 'node:console'
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { basename, relative, resolve } from 'node:path'
import { availableParallelism } from 'node:os'
import process from 'node:process'
import { digest } from './browser/coverage.mjs'
import { inventory, mappings, record, score } from './coverage-lines.mjs'

const read = file => readFileSync(file, 'utf8')

// Reproduce build.mjs with external maps. Only byte-identical shipped JS
// earns credit. The journeys still load dist, never this temporary output.
async function mappedBundles(outdir, files) {
  await bundles(outdir, 'external')
  const result = new Map()
  for (const file of globSync(`${outdir}/*.js`)) {
    const code = read(file)
    if (code !== read(`dist/browser/${basename(file)}`)) throw Error(`Coverage build differs: ${file}`)
    const points = []
    mappings(code, JSON.parse(read(`${file}.map`)), (source, line, offset) => {
      const lines = files.get(relative('.', resolve(outdir, source)))
      if (lines?.has(line)) points.push([offset, lines, line])
    })
    result.set(digest(code), { length: code.length, points })
  }
  return result
}

export async function report(dir, hits) {
  const files = new Map(globSync('apps/tv/**/*.{ts,tsx}').map(file => [file, inventory(file, read(file))]))
  const scripts = await mappedBundles(dir, files)
  for (const file of globSync(`${hits}/*.json`)) {
    for (const [hash, ranges] of JSON.parse(read(file))) {
      if (scripts.has(hash)) record(scripts.get(hash), ranges)
    }
  }
  for (const [file, lines] of files) {
    const missed = [...lines].filter(([, hit]) => !hit).map(([line]) => line + 1)
    if (missed.length) console.log(`${file} missed: ${missed.join(', ')}`)
  }
  console.log(score(files, 95))
}

if (import.meta.main) {
  const dir = mkdtempSync('dist/coverage-')
  const hits = `${dir}/hits`
  try {
    mkdirSync(hits)
    // V8 coverage retains scripts across reloads. Bound concurrent Chrome instances.
    const concurrency = Math.max(1, Math.min(3, availableParallelism() - 1))
    execFileSync(process.execPath, ['--test', `--test-concurrency=${concurrency}`, 'scripts/browser/*.test.mjs'], {
      stdio: 'inherit', env: { ...process.env, TV_COVERAGE: hits },
    })
    await report(dir, hits)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
