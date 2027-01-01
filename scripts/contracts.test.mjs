import test from 'node:test'
import assert from 'node:assert/strict'
import { checkFeatures, checkOperation } from './contracts/check.mjs'

const text = { type: 'string' }
const integer = { type: 'integer' }
const number = { type: 'number' }
const bool = { type: 'boolean' }
const label = { type: ['string', 'null'] }
const object = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required })
const json = schema => ({ content: { 'application/json': { schema } } })
const get = schema => ({ responses: { 200: json(schema) } })
const query = (name, schema) => ({ in: 'query', name, schema })
const id = { in: 'path', name: 'id', required: true, schema: text }
const ref = name => ({ $ref: `#/components/schemas/${name}` })

test('native probes must accept a grant alone and advertise byte seeking', () => {
  const playbackGrant = { type: 'apiKey', in: 'query', name: 'grant' }
  const head = { parameters: [id, query('start_seconds', number)], security: [{ playbackGrant: [] }],
    responses: { 200: { headers: { 'Accept-Ranges': {} } }, 206: { headers: { 'Content-Range': {} } } } }
  const spec = { paths: { '/api/v1/items/{id}/playback-stream': { head } }, components: { securitySchemes: { playbackGrant } } }
  const check = () => checkOperation(spec, 'probeGrant')
  check()
  head.security[0].bearerAuth = []
  assert.throws(check, /authentication/)
  delete head.security[0].bearerAuth
  playbackGrant.in = 'header'
  assert.throws(check, /grant query/)
  playbackGrant.in = 'query'
  delete head.responses[200].headers['Accept-Ranges']
  assert.throws(check, /Accept-Ranges/)
})

function login() {
  const request = object({ username: text, password: text, remember: bool }, ['username', 'password'])
  const profile = object({ id: text, display_name: text, kind: text, avatar_key: label,
    theme_id: label, max_content_rating: label }, ['id', 'display_name'])
  const user = object({ id: text, username: text, profile: ref('Profile') })
  const auth = object({ token: text, user, extra: integer })
  const post = { ...get(ref('Auth')), requestBody: json(request) }
  const spec = { paths: { '/api/v1/auth/login': { post } }, components: { schemas: { Auth: auth, Profile: profile } } }
  return { spec, post, request, profile }
}

test('login tolerates additive changes but rejects required inputs, changed types and missing fields', () => {
  const { spec, request, post } = login()
  const check = () => checkOperation(spec, 'login')
  check()
  request.required.push('remember')
  assert.throws(check, /request.remember/)
  request.required.pop()
  request.properties.password = integer
  assert.throws(check, /request.password/)
  delete request.properties.password
  assert.throws(check, /request.password/)
  delete post.requestBody
  assert.throws(check, /login request/)
})

test('login requires non-null nested identity even behind references', () => {
  const { spec, profile } = login()
  const check = () => checkOperation(spec, 'login')
  profile.properties.id = label
  assert.throws(check, /response 200.user.profile.id: incompatible nullability/)
  profile.required.shift()
  assert.throws(check, /profile.id: response must require/)
  spec.components.schemas.Profile = ref('Profile')
  assert.throws(check, /unsupported reference/)
  delete spec.components.schemas.Profile
  assert.throws(check, /missing definition/)
})

function features() {
  const { spec } = login()
  const start = get(object({ session_id: text, master_playlist_url: text, start_seconds: number, duration_seconds: number,
    delivered_mode: text }))
  start.parameters = [query('client_session_id', text), query('start_seconds', number),
    query('playback_sync', bool), query('hdr', bool), query('subtitle_track_id', text)]
  const track = object({ track_index: integer, language: label, codec: label, channels: integer })
  const summary = object({ container: label, video_codec: label, video_profile: label, video_frame_rate: number,
    video_pix_fmt: label, duration_seconds: number,
    resolution_width: integer, resolution_height: integer, dolby_vision_profile: integer })
  const technical = object({
    probe_state: { type: 'string', enum: ['pending', 'ok', 'failed'] },
    hdr_output_available: bool, hdr_output_codec: label, high_bit_depth: bool,
    source_hdr: bool, audio_tracks: { type: 'array', items: track }, summary: { oneOf: [{ type: 'null' }, summary] },
    subtitle_tracks: { type: 'array', items: object({
      language: label, format: text, title: label, forced: bool, hearing_impaired: bool,
    }) },
  })
  spec.paths['/api/v1/items/{id}/hls'] = { parameters: [id], get: start }
  spec.paths['/api/v1/items/{id}/technical-info'] = { parameters: [id], get: get(technical) }
  return { spec, technical, track, start }
}

test('baseline permits absent groups; full requires both and validates polling semantics', () => {
  const { spec } = features()
  const baseline = () => checkFeatures(spec, 'baseline')
  assert.deepEqual(baseline(), { audio: false, pair: false })
  assert.throws(() => checkFeatures(spec), /device\/start/)
  assert.throws(() => checkFeatures(spec, 'base'), /Unknown MARINER_CONTRACT/)
  const post = { ...get(ref('Auth')), requestBody: json(object({ device_code: text })) }
  spec.paths['/api/v1/auth/device/poll'] = { post }
  assert.throws(baseline, /device\/start/)
  spec.paths['/api/v1/auth/device/start'] = { post: get(object({
    user_code: text, device_code: text, verification_uri: text, expires_in: integer, interval: integer,
  })) }
  assert.throws(baseline, /poll response 202/)
  post.responses[202] = {}
  assert.throws(baseline, /poll response 429/)
  post.responses[429] = {}
  assert.equal(baseline().pair, true)
  assert.throws(() => checkFeatures(spec), /audio_track_index/)
  delete spec.paths['/api/v1/auth/device/poll']
  assert.throws(baseline, /device\/poll/)
})

test('either audio signal requires complete HLS support including numeric track indices', () => {
  const { spec, technical, start, track } = features()
  const check = () => checkFeatures(spec, 'baseline')
  technical.properties.hls_audio_selection = bool
  assert.throws(check, /query.audio_track_index/)
  delete technical.properties.hls_audio_selection
  start.parameters.push(query('audio_track_index', integer))
  assert.throws(check, /hls_audio_selection/)
  technical.properties.hls_audio_selection = text
  assert.throws(check, /hls_audio_selection: expected boolean/)
  technical.properties.hls_audio_selection = bool
  technical.properties.preferred_audio_index = integer
  Object.assign(track.properties, { title: label, is_default: bool, visual_impaired: bool, commentary: bool })
  assert.equal(check().audio, true)
  track.properties.track_index = number
  assert.throws(check, /audio_tracks\[\].track_index: expected integer/)
})

test('HLS checks inherited path parameters, optional queries and unsent required inputs', () => {
  const { spec, start } = features()
  const check = () => checkOperation(spec, 'start', false)
  check()
  const hdr = start.parameters.find(param => param.name === 'hdr')
  hdr.required = true
  assert.throws(check, /query.hdr/)
  hdr.required = false
  start.parameters.at(-1).required = true
  assert.throws(check, /query.subtitle_track_id/)
  start.parameters.push({ ...id, required: false })
  assert.throws(check, /required path parameter id/)
})

test('control checks each sent variant regardless of order, allowing new server actions', () => {
  const action = value => ({ type: 'string', enum: [value] })
  const seek = object({ action: action('seek'), position: number })
  const subtitle = object({ action: action('set_subtitle'), track_id: label })
  const oneOf = [seek, subtitle, ...['pause', 'play', 'other'].map(value => object({ action: action(value) }))]
  const post = { requestBody: json({ oneOf }), parameters: [id], responses: { 204: {} } }
  const spec = { paths: { '/api/v1/parties/{id}/control': { post } } }
  const check = () => checkOperation(spec, 'controlParty')
  check()
  subtitle.properties.track_id = text
  assert.throws(check, /action=set_subtitle.track_id/)
  subtitle.properties.track_id = label
  seek.properties.position = integer
  assert.throws(check, /action=seek.position/)
  oneOf.shift()
  assert.throws(check, /action=seek/)
})

test('sync checks outcome enum, nullable state branch and required response fields', () => {
  const outcome = { type: 'string', enum: ['current', 'applied', 'conflict', 'duplicate', 'below_floor'] }
  const state = object({ completed: bool, position_seconds: number, duration_seconds: number })
  const result = object({ outcome, revision: integer, version: integer, viewer_id: text, transport_read_only: bool,
    launch_id: label, state: { oneOf: [state, { type: 'null' }] } })
  const spec = { paths: { '/api/v1/items/{id}/playback-sync': { parameters: [id], post: get(result) } } }
  const check = () => checkOperation(spec, 'launch')
  check()
  outcome.enum.push('unknown')
  assert.throws(check, /unexpected enum value unknown/)
  outcome.enum.splice(-2)
  assert.throws(check, /missing enum value below_floor/)
  outcome.enum.push('below_floor')
  state.required.shift()
  assert.throws(check, /state.completed/)
})

test('subtitle fetch requires a successful WebVTT response with both path parameters', () => {
  const op = { parameters: [id, { ...id, name: 'track_id' }], responses: { 200: { content: { 'text/vtt': {} } } } }
  const spec = { paths: { '/api/v1/items/{id}/subtitles/{track_id}': { get: op } } }
  const check = () => checkOperation(spec, 'track')
  check()
  op.responses[200] = json(text)
  assert.throws(check, /expected text\/vtt/)
  delete op.responses[200]
  assert.throws(check, /missing success/)
})
