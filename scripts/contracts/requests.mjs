import { choices, closed, nullable, optional, variants } from './schema.mjs'

const text = 'string'
const count = 'integer'
const paging = { offset: count, limit: count }
const sorts = [choices('title_asc', 'title_desc', 'added_desc', 'year_desc', 'year_asc', 'rating_desc', 'runtime_asc')]
const browse = { ...paging, sorts, filter: optional('unknown') }
const playlist = { name: text, rules: 'unknown', sorts: [text] }
const sample = { position_seconds: 'number', duration_seconds: 'number' }
const mutation = { expected_viewer: text, mutation_id: text, base_revision: count }
const write = { ...mutation, ...sample, launch_id: text }

export const bodies = {
  snapshots: { item_ids: [text] },
  issueGrant: { mode: choices('direct', 'remux'), container: text, video_codec: text, audio_codec: text, start_seconds: 'number' },
  previewCaption: { provider: text, provider_file_id: text, language: optional(nullable(text)),
    title: optional(nullable(text)), release_name: optional(nullable(text)), hearing_impaired: 'boolean', forced: 'boolean' },
  login: { username: text, password: text },
  devicePoll: { device_code: text },
  theme: { theme_id: nullable(text) },
  profile: { display_name: text, avatar_key: nullable(text) },
  password: { current_password: text, new_password: text },
  renameDevice: { name: nullable(text) },
  mergeDevice: { target_id: text },
  setPreference: { value: 'unknown' },
  createParty: { item_id: text },
  readyParty: { ready: 'boolean' },
  controlParty: variants('action', {
    play: {}, pause: {}, seek: { position: 'number' }, set_subtitle: { track_id: nullable(text) },
  }),
  chatParty: { body: text, kind: closed(choices('text', 'reaction')) },
  browse: { ...browse, scope: { kind: choices('library', 'all'), id: optional(text) } },
  browseFavorites: { ...browse, scope: { kind: choices('favorites') } },
  createCollection: { name: text },
  updateCollection: { name: text },
  addCollectionItem: { media_item_id: optional(text), show_id: optional(text) },
  createPlaylist: playlist,
  updatePlaylist: playlist,
  progress: sample,
  sync: variants('intent', { progress: write, replay: write, reset: mutation, watched: mutation }),
}

export const legacySync = variants('intent', { progress: write, replay: write, reset: mutation })

export function queries(audio) {
  return {
    grantedMedia: { start_seconds: 'number' }, probeGrant: { start_seconds: 'number' },
    person: paging, genre: paging, playlistItems: paging, library: paging,
    collection: paging, favorites: paging, episodes: paging,
    search: { ...paging, q: text, type: optional(choices('movie', 'tv', 'music')) },
    people: {
      ...paging, sort: optional(choices('credits', 'name', 'recent')),
      direction: optional(choices('asc', 'desc')), role: optional(choices('actor', 'director', 'writer')),
    },
    collections: { contains_item_id: optional(text), contains_show_id: optional(text) },
    activity: { page: count, per_page: count },
    start: {
      client_session_id: text, start_seconds: 'number', playback_sync: optional('boolean'), hdr: optional('boolean'),
      subtitle_track_id: optional(text), ...audio && { audio_track_index: optional(count) },
    },
    stop: { client_session_id: text },
  }
}
