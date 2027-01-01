import { choices, closed, nullable, optional, variants } from './schema.mjs'

const text = 'string'
const number = 'number'
const bool = 'boolean'
const label = optional(nullable(text))
const numeric = optional(nullable(number))
const named = { id: text, name: text }
const group = { ...named, item_count: number }
const collection = { ...group, contains_target: optional(nullable(bool)) }
const playlist = { ...named, rules: 'unknown', sorts: label }
const library = { ...group, type: text }
const person = { ...named, headshot_url: label, credit_count: numeric }
const art = { id: text, year: numeric, overview: label, poster_url: label, backdrop_url: label }
const rated = { ...art, content_rating: label, mariner_score: numeric, original_language: label }
const item = {
  ...rated, library_id: text, title: nullable(text), missing_since: numeric, favorited: bool,
  position_seconds: numeric, duration_seconds: numeric, season_number: numeric, episode_number: numeric,
  show_title: label, season_id: label, runtime: numeric, tagline: label, art_chain_resolved: optional(bool),
}
const show = { ...rated, title: text, average_runtime: numeric, original_network: label }
const season = { ...art, name: label, season_number: number }
const entry = variants('kind', { movie: { item }, music: { item }, tv: { show, episode_count: numeric } })
const page = { total: number, offset: number, limit: number }
const entries = { ...page, items: [entry] }
const items = { ...page, items: [item] }
const credit = { person_id: label, name: text, headshot_url: label }
const credits = {
  genres: optional([{ id: label, name: text }]), cast: optional([{ ...credit, character_name: label }]),
  crew: optional([{ ...credit, job: label }]),
}
const identity = { id: text, item_id: text, item_title: text, poster_url: label, state: choices('live', 'lobby') }
const member = { display_name: text, avatar_key: label }
const party = {
  ...identity, duration_seconds: number, created_by: optional(nullable({ ...member, user_id: text })),
  seats: [{ ...member, user_id: text, ready: bool, connected: bool }],
  recent_chat: [{ ...member, id: number, user_id: label, body: text, kind: label }],
  transport: optional(nullable({
    playing: bool, position_seconds: number, paused_by: optional(nullable({ display_name: text })),
    session: optional(nullable({ session_id: text, session_start_seconds: number, subtitle_track_id: optional(nullable(text)) })),
  })),
}
const profile = { id: text, display_name: text, kind: label, theme_id: label, avatar_key: label, max_content_rating: label }
const viewer = { id: text, username: text, profile }
const auth = { token: text, user: viewer }
const pair = { key: text, value: 'unknown' }
const applied = { ...pair, source: text, applied: bool }
const state = { position_seconds: number, duration_seconds: number, completed: bool }
const snapshot = {
  viewer_id: text, version: 'integer', revision: 'integer', transport_read_only: bool,
  outcome: closed(choices('current', 'applied', 'conflict', 'duplicate', 'below_floor')),
  launch_id: label, state: nullable(state),
}

function technical(audio) {
  return {
    ...audio && { hls_audio_selection: optional(nullable(bool)), preferred_audio_index: numeric },
    probe_state: optional(choices('pending', 'ok', 'failed')),
    high_bit_depth: optional(nullable(bool)),
    source_hdr: optional(nullable(bool)), hdr_output_available: optional(nullable(bool)), hdr_output_codec: label,
    audio_tracks: [{ track_index: audio ? 'integer' : numeric, language: label, codec: label, channels: numeric,
      ...audio && { title: label, is_default: optional(bool), visual_impaired: optional(bool), commentary: optional(bool) } }],
    subtitle_tracks: optional(nullable([{
      language: label, title: label, format: label, forced: optional(bool), hearing_impaired: optional(bool),
    }])),
    summary: optional(nullable({
      container: label, video_codec: label, video_profile: label, video_frame_rate: numeric,
      video_pix_fmt: label, duration_seconds: numeric,
      resolution_width: numeric, resolution_height: numeric, dolby_vision_profile: numeric,
    })),
  }
}

// null means the TV ignores the response body. Strings are non-JSON media types.
const grantResponses = {
  issueGrant: { grant_id: text, playback_url: text, renew_after_seconds: number, expires_in_seconds: number },
  renewGrant: { renew_after_seconds: number, expires_in_seconds: number },
  revokeGrant: null, grantedMedia: null, probeGrant: null,
}

const adjacent = { id: text, title: label, season_id: label }
const history = { state, snapshot, launch: snapshot, sync: snapshot, progress: null,
  snapshots: { version: 'integer', items: [{ media_item_id: text, snapshot: nullable(snapshot) }] } }

export function responses(audio) {
  return {
    ...grantResponses,
    themes: [{ ...named, description: label }], theme: profile, password: { status: choices('password_changed') },
    parties: [{ ...identity, created_by_name: text, created_by_avatar_key: label, seat_count: number }],
    createParty: party, party, joinParty: party, readyParty: party, startParty: party,
    controlParty: null, chatParty: null, leaveParty: null, partyEvents: 'text/event-stream',
    preferences: { preferences: [{
      ...pair, source: optional(text), hidden: optional(bool), options: optional([text]), min: numeric, max: numeric,
    }] },
    setPreference: applied, resetPreference: applied,
    browse: entries, browseFavorites: items, people: { ...page, people: [person] },
    personDetail: person, person: entries, genres: [{ ...group, image_url: label }], genre: entries,
    collectionDetail: collection, createCollection: collection, updateCollection: collection,
    deleteCollection: null, addCollectionItem: null, removeCollectionItem: null,
    playlists: [playlist], playlist, playlistItems: entries, createPlaylist: playlist, updatePlaylist: playlist,
    deletePlaylist: null, ...history,
    start: { session_id: text, master_playlist_url: text, start_seconds: number, duration_seconds: number, delivered_mode: label },
    stop: null, asset: null,
    tracks: [{
      id: text, servable: bool, language: label, title: label, format: text, forced: optional(bool),
      hearing_impaired: optional(bool), burnable: optional(bool), is_default: optional(bool),
    }],
    technical: technical(audio), related: entries, relatedShows: [show],
    frames: { thumb_width: number, thumb_height: number, tile_rows: number, tile_columns: number, frames: 'unknown' },
    sprite: 'image/jpeg', track: 'text/vtt',
    candidates: [{ provider: text, provider_file_id: text, language: label, title: label,
      release_name: label, hearing_impaired: bool, forced: bool }],
    previewCaption: 'text/vtt',
    markers: { analysis_status: optional(text), markers: [{ kind: text, title: label, start_seconds: number, end_seconds: numeric }] },
    next: adjacent, previous: adjacent,
    login: auth, devicePoll: auth, viewer, profile,
    deviceStart: { device_code: text, user_code: text, verification_uri: text, expires_in: number, interval: number },
    stats: { total_watched_seconds: number, total_plays: number, total_completed_items: number,
      monthly: optional(nullable([{ month: text, watched_seconds: number }])) },
    activity: { total: number, items: [{ id: text, created_at: number, event_name: text, event_data: 'unknown' }] },
    devices: [{ id: text, name: label, label, model: label, platform: label, browser: label,
      active_session_count: number, last_seen_at: number }],
    renameDevice: null, mergeDevice: null, revokeDevice: null, revoke: null, logout: null, logoutAll: null,
    sessions: [{ id: text, is_current: bool, device_id: label, device_name: label, device_label: label,
      browser: label, platform: label, last_seen_at: number, expires_at: number }],
    home: { libraries: [library], featured: [entry], continue_watching: [item], up_next: [item],
      favorites: [item], recently_added: [{ library, recently_added: [entry] }] },
    libraries: [library], library: entries, search: { ...entries, people: optional([person]), suggestion: label },
    collections: [collection], collection: entries, favorites: items, favorite: null, unfavorite: null,
    item: { ...item, ...credits, album_id: label, track_number: numeric },
    show: { show, seasons: [season], ...credits }, season: { season, show: { id: label, title: text }, ...credits },
    seasons: [season], episodes: items,
  }
}
