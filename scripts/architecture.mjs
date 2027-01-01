import { posix as path } from 'node:path'
import ts from 'typescript'
import { cycles, runtimeTargets } from './architecture-cycles.mjs'

// Each new production module must declare its permitted dependencies here.
const edges = new Map([
  ['artwork', []],
  ['captions', []],
  ['delivery', []],
  ['home', []],
  ['navigation', []],
  ['party', []],
  ['playback', []],
  ['progress', ['playback']],
])

// Runtime entry points that one screen provides to another.
const consumers = new Map([
  ['browse', new Set(['collections/CollectionEditor.tsx', 'playlists/PlaylistEditor.tsx'])],
  ['party', new Set(['browse/cards.ts', 'player/shared.ts'])],
])

function soloDependency(owner, entry) {
  return owner === 'party' && ['api/playback.ts', 'api/progress.ts', 'api/progressWriter.ts'].includes(entry)
}

function* screenEdges(file, targets) {
  if (!file.startsWith('apps/tv/')) return
  const owner = path.dirname(file).slice('apps/tv/'.length)
  for (const target of targets) {
    if (!target.startsWith('apps/tv/')) continue
    const entry = target.slice('apps/tv/'.length)
    const area = path.dirname(entry)
    if (soloDependency(owner, entry)) yield `${file}: solo playback dependency: ${entry}`
    if (['.', 'api', owner].includes(area)) continue
    if (file === 'apps/tv/main.tsx' && entry === 'browse/Browser.tsx') continue
    if (!consumers.get(owner)?.has(entry)) yield `${file}: private screen dependency: ${entry}`
  }
}

function checkImport(file, node) {
  const specifier = node.moduleSpecifier.text
  if (specifier === 'hls.js') return checkEngine(file, node)
  const test = file.endsWith('.test.ts')
  if (file.startsWith('apps/tv/')) return checkShellImport(file, specifier)
  if (test && ['node:test', 'node:assert/strict'].includes(specifier)) return
  if (!specifier.startsWith('.') || !specifier.endsWith('.ts')) return 'unapproved dependency'
  const target = path.join(path.dirname(file), specifier)
  if (!target.startsWith('packages/') || target.endsWith('.test.ts')) return 'invalid import target'
  return checkEdge(file.split('/')[1], test, target)
}

function checkEngine(file, node) {
  if (file !== 'apps/tv/player/hls.ts' || !node.importClause?.isTypeOnly) return 'HLS types only in the player adapter'
}

function checkShellImport(file, specifier) {
  if (file.startsWith('apps/tv/api/')) {
    if (specifier === 'valibot') return
    const target = path.join(path.dirname(file), specifier)
    if (!/^apps\/tv\/api\/[\w-]+\.ts$/.test(target)) return 'API cannot import presentation'
    return
  }
  if (['preact', 'preact/hooks'].includes(specifier)) return
  if (specifier === './en.json') return
  if (!specifier.startsWith('.')) return 'unapproved shell dependency'
  const target = path.join(path.dirname(file), specifier)
  if (/^apps\/tv\/.*\.tsx?$/.test(target)) return
  if (/^packages\/[^/]+\/index\.ts$/.test(target) && edges.has(target.split('/')[1])) return
  return 'shell must use the public index'
}

function checkEdge(owner, test, target) {
  const [, dependency, ...rest] = target.split('/')
  if (dependency === 'testing') return test ? undefined : 'test factory in production'
  if (owner === dependency && !test) return
  if (rest.join('/') !== 'index.ts') return 'use the public index'
  if (test || owner === 'testing' || edges.get(owner)?.includes(dependency)) return
  return 'forbidden dependency'
}

function* descendants(node) {
  const children = []
  ts.forEachChild(node, child => { children.push(child) })
  for (const child of children) {
    yield child
    yield* descendants(child)
  }
}

function fingerprint(body, source) {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, undefined, body.getText(source))
  const tokens = []
  while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken) tokens.push(scanner.getTokenText())
  if (tokens.length >= 60) return JSON.stringify(tokens)
}

function* checkFile(file, source, files) {
  const test = file.endsWith('.test.ts')
  if (file.endsWith('/index.ts')) {
    if (!source.statements.every(ts.isExportDeclaration)) yield `${file}: public index only re-exports`
  } else if (test) {
    const entry = `packages/${file.split('/')[1]}/index.ts`
    if (!source.statements.some(statement => ts.isImportDeclaration(statement)
        && path.join(path.dirname(file), statement.moduleSpecifier.text) === entry)) yield `${file}: test through ${entry}`
    if (![...descendants(source)].some(node => ts.isCallExpression(node)
        && ts.isIdentifier(node.expression) && node.expression.text === 'test')) yield `${file}: missing test case`
  } else if (!file.startsWith('packages/testing/') && !files.has(file.replace(/\.ts$/, '.test.ts'))) {
    yield `${file}: missing sibling test`
  }
}

function isLocalTestFunction(file, node) {
  if (!file.endsWith('.test.ts')) return false
  if (ts.isFunctionDeclaration(node)) return true
  if (!ts.isVariableDeclaration(node) || !node.initializer) return false
  return ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)
}

function forbiddenNetwork(file, node) {
  return ts.isIdentifier(node) && ['fetch', 'XMLHttpRequest'].includes(node.text)
    && file !== 'apps/tv/api/transport.ts'
}

function* checkNodes(file, source, bodies) {
  for (const node of descendants(source)) {
    if (forbiddenNetwork(file, node)) yield `${file}: network outside transport`
    if (node.moduleSpecifier) {
      const error = checkImport(file, node)
      if (error) yield `${file}: ${error}: ${node.moduleSpecifier.text}`
    }
    if (isLocalTestFunction(file, node)) {
      yield `${file}: move named test functions to packages/testing`
    }
    if (!ts.isFunctionLike(node) || !node.body) continue
    const key = fingerprint(node.body, source)
    if (!key) continue
    const location = `${file}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`
    if (bodies.has(key)) yield `${location}: duplicate body of ${bodies.get(key)}`
    bodies.set(key, location)
  }
}

export function* violations(files) {
  const bodies = new Map()
  const graph = new Map()
  for (const [file, text] of files) {
    const parts = text.split(/\r\n?|\n/)
    const lines = parts.at(-1) === '' ? parts.length - 1 : parts.length
    if (lines > 200) yield `${file}: ${lines} physical lines (maximum 200)`
    if (file.endsWith('.css')) continue
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest)
    const targets = runtimeTargets(file, source)
    graph.set(file, targets)
    yield* screenEdges(file, targets)
    if (file.startsWith('scripts/')) continue
    const [root, owner] = file.split('/')
    const shell = /^apps\/tv\/.*\.tsx?$/.test(file)
    if (!shell && !registered(root, owner, file)) {
      yield `${file}: unregistered source`
      continue
    }
    if (/(^|\/)(utils|helpers|common|misc)(\/|\.)/i.test(file)) yield `${file}: name the responsibility`
    if (!shell) yield* checkFile(file, source, files)

    yield* checkNodes(file, source, bodies)
  }
  yield* cycles(graph)
}

function registered(root, owner, file) {
  return root === 'packages' && (edges.has(owner) || owner === 'testing')
    && file.endsWith('.ts') && !file.endsWith('.d.ts')
}
