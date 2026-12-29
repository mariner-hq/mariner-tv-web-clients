import { transformSync } from 'esbuild'
import { SourceMap } from 'node:module'

// Source maps and V8 both use UTF-16 offsets. Visit segment starts only:
// carrying the preceding mapping across a function boundary can invent hits.
export function mappings(code, payload, visit) {
  const map = new SourceMap(payload)
  let offset = 0
  for (const [line, text] of code.split('\n').entries()) {
    for (let col = 0; col < text.length; col++) {
      const m = map.findEntry(line, col)
      if (m.generatedLine === line && m.generatedColumn === col && m.originalSource) {
        visit(m.originalSource, m.originalLine, offset + col)
      }
    }
    offset += text.length + 1
  }
}

// Inventory each source independently, including unreferenced and lazy modules.
export function inventory(file, source) {
  const lines = source.split('\n')
  const { code, map } = transformSync(source, {
    loader: file.endsWith('.tsx') ? 'tsx' : 'ts', minify: true, sourcemap: 'external',
  })
  const result = new Map()
  mappings(code, JSON.parse(map), (_, line) => {
    if (/[\p{L}\d$]/u.test(lines[line]) && !/^\s*import\s/.test(lines[line])) result.set(line, false)
  })
  return result
}

// Nested zero-count blocks override their executed parents within one script.
// Merge separate navigations and tests only after resolving those overrides.
export function record(bundle, ranges) {
  const mask = new Uint8Array(bundle.length)
  ranges.sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset)
  for (const { startOffset, endOffset, count } of ranges) {
    mask.fill(Number(count > 0), startOffset, endOffset)
  }
  for (const [offset, lines, line] of bundle.points) {
    if (mask[offset]) lines.set(line, true)
  }
}

export function score(files, minimum) {
  const lines = [...files.values()].flatMap(file => [...file.values()])
  const hits = lines.filter(Boolean).length
  const percent = 100 * hits / lines.length
  const message = `apps/tv: ${hits}/${lines.length} mapped lines (${percent.toFixed(2)}%, minimum ${minimum}%)`
  if (!(percent >= minimum)) throw Error(message)
  return message
}
