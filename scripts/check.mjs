import { globSync, readFileSync } from 'node:fs'
import process from 'node:process'
import console from 'node:console'
import { violations } from './architecture.mjs'

const files = globSync('{apps,packages,scripts}/**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts,css}')
const sources = new Map(files.map(file => [file, readFileSync(file, 'utf8')]))
let lines = 0
for (const [file, text] of sources) {
  if (file.startsWith('scripts/') || file.endsWith('.css')) continue
  if (!file.endsWith('.test.ts') && !file.startsWith('packages/testing/')) {
    lines += text.trimEnd().split('\n').length
  }
}
if (!lines) throw new Error('No TV sources found')
console.log(`Production TypeScript: ${lines} lines`)
if (lines >= 10000) throw Error('Review module ownership and the production code budget before growing past 10,000 lines')
for (const error of violations(sources)) {
  console.error(error)
  process.exitCode = 1
}
