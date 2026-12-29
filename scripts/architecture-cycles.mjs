import { posix as path } from 'node:path'
import ts from 'typescript'

function onlyTypes(bindings) {
  const elements = bindings?.elements
  return elements?.length && elements.every(element => element.isTypeOnly)
}

function importsOnlyTypes(clause) {
  return clause?.isTypeOnly || (!clause?.name && onlyTypes(clause?.namedBindings))
}

function runtimeSpecifier(statement) {
  if (ts.isImportDeclaration(statement) && !importsOnlyTypes(statement.importClause)) return statement.moduleSpecifier.text
  if (ts.isExportDeclaration(statement) && !statement.isTypeOnly && !onlyTypes(statement.exportClause)) {
    return statement.moduleSpecifier?.text
  }
}

export function runtimeTargets(file, source) {
  const targets = new Set()
  for (const statement of source.statements) {
    const specifier = runtimeSpecifier(statement)
    if (specifier?.startsWith('.')) targets.add(path.join(path.dirname(file), specifier))
  }
  return targets
}

export function* cycles(graph) {
  const done = new Set()
  const active = new Map()

  function* visit(file) {
    if (done.has(file) || !graph.has(file)) return
    if (active.has(file)) {
      const loop = [...active.keys()].slice(active.get(file))
      yield `runtime cycle: ${[...loop, file].join(' -> ')}`
      return
    }
    active.set(file, active.size)
    for (const target of graph.get(file)) yield* visit(target)
    active.delete(file)
    done.add(file)
  }

  for (const file of graph.keys()) yield* visit(file)
}
