import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = file => readFileSync(file, 'utf8')

test('external GitHub Actions use full commit IDs', () => {
  const workflows = globSync('.github/workflows/*.{yml,yaml}')
  assert.ok(workflows.length)
  for (const file of workflows) {
    for (const [, action] of read(file).matchAll(/^\s*(?:-\s+)?uses:\s+(\S+)/gm)) {
      if (!action.startsWith('./')) assert.match(action, /@[a-f0-9]{40}$/, `${file}: ${action}`)
    }
  }
})

test('direct package versions are exact and registry downloads have integrity hashes', () => {
  const { dependencies, devDependencies } = JSON.parse(read('package.json'))
  for (const [name, version] of Object.entries({ ...dependencies, ...devDependencies })) {
    assert.match(version, /^\d+\.\d+\.\d+$/, name)
  }
  const packages = read('pnpm-lock.yaml').split('\npackages:\n')[1].split('\nsnapshots:\n')[0]
  const entries = packages.split(/^ {2}\S.*:\s*$/m).slice(1)
  assert.ok(entries.length)
  for (const entry of entries) {
    assert.match(entry, /^ {4}resolution: \{integrity: sha512-[A-Za-z0-9+/]{86}==\}$/m)
  }
})
