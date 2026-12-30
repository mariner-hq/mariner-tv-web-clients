import assert from 'node:assert/strict'
import { endpoints } from '../../apps/tv/api/endpoints.ts'
import { bodies, queries } from './requests.mjs'
import { responses } from './responses.mjs'
import { checkSchema, resolve } from './schema.mjs'

function operation(spec, name) {
  const at = endpoints[name]
  const [method, path] = at.split(' ')
  const resource = spec.paths[path]
  const definition = resource?.[method.toLowerCase()]
  assert(definition, `Missing server operation: ${at}`)
  const params = new Map()
  for (const raw of [...resource.parameters ?? [], ...definition.parameters ?? []]) {
    const param = resolve(spec, raw, at)
    params.set(`${param.in}.${param.name}`, param)
  }
  return { definition, params, path, at }
}

function parameters(spec, { params, path, at }, query) {
  const expected = new Set()
  for (const [, key] of path.matchAll(/\{(\w+)\}/g)) {
    const param = params.get(`path.${key}`)
    assert(param?.required, `${at}: missing required path parameter ${key}`)
    expected.add(`path.${key}`)
    checkSchema(spec, param.schema, 'string', true, `${at} path.${key}`)
  }
  const properties = {}
  const required = []
  for (const [key, param] of params) {
    if (param.in === 'query') {
      properties[param.name] = param.schema
      if (param.required) required.push(param.name)
    } else assert(!param.required || expected.has(key), `${at}: unexpected required ${key}`)
  }
  checkSchema(spec, { type: 'object', properties, required }, query ?? {}, true, `${at} query`)
}

function request(spec, { definition, at }, shape) {
  const body = definition.requestBody && resolve(spec, definition.requestBody, at)
  if (!shape) return assert(!body?.required, `${at}: unexpected required body`)
  checkSchema(spec, body?.content?.['application/json']?.schema, shape, true, `${at} request`)
}

const handledErrors = { password: 401, devicePoll: 429, state: 404, snapshot: 404, sync: 409, related: 404, relatedShows: 404 }

function statuses(spec, { definition, at }, name) {
  const success = Object.keys(definition.responses ?? {}).filter(status => /^2\d\d$/.test(status))
  const extra = { next: '204', devicePoll: '202' }[name]
  for (const status of [extra, handledErrors[name]].filter(Boolean)) {
    resolve(spec, definition.responses?.[status], `${at} response ${status}`)
  }
  const normal = success.filter(status => status !== extra)
  assert(normal.length, `${at}: missing success response`)
  if (name === 'devicePoll') assert.deepEqual(normal, ['200'], `${at}: expected approved 200`)
  return normal
}

function response(spec, op, name, shape) {
  const { definition, at } = op
  for (const status of statuses(spec, op, name)) {
    const result = resolve(spec, definition.responses[status], at)
    if (shape === null) continue
    const location = `${at} response ${status}`
    if (typeof shape === 'string') assert(result.content?.[shape], `${location}: expected ${shape}`)
    else checkSchema(spec, result.content?.['application/json']?.schema, shape, false, location)
  }
}

const pairing = ['deviceStart', 'devicePoll']

function advertisesAudio(spec) {
  const { definition, at } = operation(spec, 'technical')
  const result = resolve(spec, definition.responses?.[200], at)
  const schema = resolve(spec, result.content?.['application/json']?.schema, at)
  return Object.hasOwn(schema.properties ?? {}, 'hls_audio_selection')
    || [...operation(spec, 'start').params.values()].some(param => param.name === 'audio_track_index')
}

export function checkOperation(spec, name, audio = true) {
  const op = operation(spec, name)
  const shapes = responses(audio)
  assert(Object.hasOwn(shapes, name), `${op.at}: missing TV contract`)
  parameters(spec, op, queries(audio)[name])
  request(spec, op, bodies[name])
  response(spec, op, name, shapes[name])
}

export function checkFeatures(spec, mode = 'full') {
  assert(['full', 'baseline'].includes(mode), `Unknown MARINER_CONTRACT: ${mode}`)
  const pair = mode === 'full' || pairing.some(name => Object.hasOwn(spec.paths, endpoints[name].split(' ')[1]))
  const audio = mode === 'full' || advertisesAudio(spec)
  if (pair) for (const name of pairing) checkOperation(spec, name)
  checkOperation(spec, 'start', audio)
  checkOperation(spec, 'technical', audio)
  return { pair, audio }
}

export function checkContracts(spec, mode) {
  const features = checkFeatures(spec, mode)
  const skipped = [...pairing, 'start', 'technical']
  if (!Object.hasOwn(spec.paths, endpoints.relatedShows.split(' ')[1])) skipped.push('relatedShows')
  const names = Object.keys(endpoints).filter(name => !skipped.includes(name))
  for (const name of names) checkOperation(spec, name)
  const count = names.length + 2 + (features.pair ? pairing.length : 0)
  return { count, ...features }
}
