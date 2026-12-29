import { readFileSync } from 'node:fs'
import process from 'node:process'
import console from 'node:console'
import { endpoints } from '../apps/tv/api/endpoints.ts'

const spec = JSON.parse(readFileSync(process.env.MARINER_SPEC ?? '../mariner-server/openapi/spec.json', 'utf8'))
for (const operation of Object.values(endpoints)) {
  const [method, path] = operation.split(' ')
  const definition = spec.paths[path]?.[method.toLowerCase()]
  if (!definition || !Object.keys(definition.responses).some(status => status.startsWith('2'))) {
    throw Error(`Missing server operation: ${operation}`)
  }
}
console.log(`Checked ${Object.keys(endpoints).length} methods and paths against OpenAPI`)
