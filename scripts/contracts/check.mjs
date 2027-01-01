import assert from 'node:assert/strict'
import * as endpoints from '../../apps/tv/api/operations.ts'
import { bodies, legacySync, queries } from './requests.mjs'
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
  if (at === endpoints.logoutAll) {
    const header = 'header.X-Mariner-Expected-User'
    checkSchema(spec, params.get(header)?.schema, 'string', true, `${at} ${header}`)
    expected.add(header)
  }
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

const handledErrors = { password: 401, devicePoll: 429, state: 404, snapshot: 404, sync: 409, related: 404, relatedShows: 404, logoutAll: 409 }

function statuses(spec, { definition, at }, name) {
  const success = Object.keys(definition.responses ?? {}).filter(status => /^2\d\d$/.test(status))
  const extra = { next: '204', previous: '204', devicePoll: '202' }[name]
  for (const status of [extra, handledErrors[name]].filter(Boolean)) {
    resolve(spec, definition.responses?.[status], `${at} response ${status}`)
  }
  const normal = success.filter(status => status !== extra)
  assert(normal.length, `${at}: missing success response`)
  if (name === 'devicePoll') assert.deepEqual(normal, ['200'], `${at}: expected approved 200`)
  if (name === 'logoutAll') assert.deepEqual(normal, ['204'], `${at}: expected 204`)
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
const grants = ['issueGrant', 'renewGrant', 'revokeGrant', 'grantedMedia', 'probeGrant']

function grantContract(spec, { definition, at }, name) {
  const media = name === 'grantedMedia' || name === 'probeGrant'
  const security = media ? 'playbackGrant' : 'bearerAuth'
  assert(definition.security?.some(option => Object.keys(option).length === 1 && option[security]),
    `${at}: missing ${security} authentication`)
  if (media) mediaContract(spec, definition, at)
}

function mediaContract(spec, definition, at) {
  const scheme = spec.components?.securitySchemes?.playbackGrant
  assert(scheme?.type === 'apiKey' && scheme.in === 'query' && scheme.name === 'grant', `${at}: expected grant query`)
  for (const [status, header] of [[200, 'Accept-Ranges'], [206, 'Content-Range']]) {
    const result = resolve(spec, definition.responses?.[status], at)
    assert(result.headers?.[header], `${at}: missing ${header}`)
  }
}

function advertisesAudio(spec) {
  const { definition, at } = operation(spec, 'technical')
  const result = resolve(spec, definition.responses?.[200], at)
  const schema = resolve(spec, result.content?.['application/json']?.schema, at)
  return Object.hasOwn(schema.properties ?? {}, 'hls_audio_selection')
    || [...operation(spec, 'start').params.values()].some(param => param.name === 'audio_track_index')
}

function requestShape(spec, name, mode) {
  if (name === 'sync' && mode === 'baseline') return legacySync
  const body = bodies[name]
  return name === 'issueGrant' && advertisesAudio(spec) ? { ...body, audio_index: 'integer' } : body
}

export function checkOperation(spec, name, audio = true, mode = 'full') {
  const op = operation(spec, name)
  if (grants.includes(name)) grantContract(spec, op, name)
  const shapes = responses(audio)
  assert(Object.hasOwn(shapes, name), `${op.at}: missing TV contract`)
  const paged = name === 'sessions' && op.params.has('query.offset')
  if (paged) shapes.sessions = { items: shapes.sessions, offset: 'integer', has_more: 'boolean' }
  parameters(spec, op, paged ? { offset: 'integer', limit: 'integer' } : queries(audio)[name])
  request(spec, op, requestShape(spec, name, mode))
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
  if (mode === 'baseline' && !spec.paths[endpoints.previous.split(' ')[1]]) skipped.push('previous')
  if (mode === 'baseline' && !spec.paths[endpoints.logoutAll.split(' ')[1]]?.delete) skipped.push('logoutAll')
  if (!grants.some(name => Object.hasOwn(spec.paths, endpoints[name].split(' ')[1]))) skipped.push(...grants)
  if (!Object.hasOwn(spec.paths, endpoints.relatedShows.split(' ')[1])) skipped.push('relatedShows')
  const names = Object.keys(endpoints).filter(name => !skipped.includes(name))
  for (const name of names) checkOperation(spec, name, features.audio, mode)
  const count = names.length + 2 + (features.pair ? pairing.length : 0)
  return { count, ...features }
}
