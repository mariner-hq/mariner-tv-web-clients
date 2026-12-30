import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import process from 'node:process'

export function releaseNotes(version, tag, changelog, repository) {
  assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/)
  assert.equal(tag, `v${version}`, 'Tag must match package.json and both TV manifests')
  const sections = changelog.split(/^## /m)
  const pending = sections[1]?.split('\n')[0].trim() === 'Unreleased'
  const section = sections[pending ? 2 : 1]
  assert(section?.startsWith(`${version} — `), 'Add the release at the top of CHANGELOG.md')
  const text = section.slice(section.indexOf('\n') + 1).trim()
  assert(text && text !== section.trim(), 'Missing release notes')
  const base = `https://github.com/${repository}/blob/${tag}/`
  return `${text.replaceAll('](docs/', `](${base}docs/`)}

### Downloads

- LG: the IPK is a Developer Mode package.
- Samsung: the WGT uses the Tizen SDK's emulator-only certificate. For a physical TV, unpack the unsigned ZIP and sign the project with your TV certificate.
- The source archive contains the tagged source. Verify downloads with \`sha256sum -c SHA256SUMS --ignore-missing\`.

This preview has not been certified by either store.
`
}

if (import.meta.main) {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  process.stdout.write(releaseNotes(version, process.argv[2], readFileSync('CHANGELOG.md', 'utf8'),
    process.env.GITHUB_REPOSITORY ?? 'mariner-hq/mariner-tv-web-clients'))
}
