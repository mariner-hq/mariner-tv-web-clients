import { globSync, readFileSync } from 'node:fs'
import process from 'node:process'
import console from 'node:console'
import { violations } from './architecture.mjs'

const files = globSync('{apps,packages}/**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}')
const sources = new Map(files.map(file => [file, readFileSync(file, 'utf8')]))
if (!sources.size) throw new Error('No TV sources found')
for (const error of violations(sources)) {
  console.error(error)
  process.exitCode = 1
}
