import assert from 'node:assert/strict'
import { existsSync, globSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { releaseNotes } from './release.mjs'

const read = file => readFileSync(file, 'utf8')
const pkg = JSON.parse(read('package.json'))
const pages = globSync(['*.md', 'docs/**/*.md', '.agents/**/*.md', '.github/**/*.md'])

function anchors(text) {
  const ids = new Set()
  for (const [, name] of text.matchAll(/^#{1,6} (.+)$/gm)) {
    ids.add(name.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-'))
  }
  for (const [, id] of text.matchAll(/<a id="([^"]+)"/g)) ids.add(id)
  return ids
}

function checkLink(file, link) {
  if (/^(https?:|mailto:)/.test(link)) return
  const [path, anchor] = decodeURIComponent(link).split('#')
  const target = path ? join(dirname(file), path) : file
  assert(!target.startsWith('../') && existsSync(target), `${file}: missing ${link}`)
  if (anchor) assert(anchors(read(target)).has(anchor), `${file}: missing anchor ${link}`)
}

test('local documentation links, images and heading anchors resolve', () => {
  assert(pages.includes('docs/README.md'))
  for (const file of pages) {
    const text = read(file)
    for (const [, link] of text.matchAll(/\]\(([^ )\n]+)/g)) checkLink(file, link)
    for (const [, link] of text.matchAll(/(?:src|srcset)="([^"]+)"/g)) checkLink(file, link)
    for (const [, link] of text.matchAll(/^\[[^\]]+\]: (\S+)/gm)) checkLink(file, link)
  }
})

test('public examples use current repository names and available commands', () => {
  for (const file of pages) {
    const text = read(file)
    assert.doesNotMatch(text, /mariner-samsung-lg-clients|\/(?:home|Users)\/[\w.-]+\/|\/tmp\/opencode\//, file)
    for (const [, script] of text.matchAll(/\bpnpm (?:run )?([a-z][\w:-]*)/g)) {
      assert(script === 'install' || Object.hasOwn(pkg.scripts, script), `${file}: unknown pnpm ${script}`)
    }
  }
  assert(read('README.md').includes(pkg.packageManager.replace('@', ' ')))
  releaseNotes(pkg.version, `v${pkg.version}`, read('CHANGELOG.md'), `mariner-hq/${pkg.name}`)
})
