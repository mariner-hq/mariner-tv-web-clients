// Method and path are checked against the server's published specification.
export const endpoints = {
  parties: 'GET /api/v1/parties',
  createParty: 'POST /api/v1/parties',
  party: 'GET /api/v1/parties/{id}',
  joinParty: 'POST /api/v1/parties/{id}/join',
  readyParty: 'POST /api/v1/parties/{id}/ready',
  startParty: 'POST /api/v1/parties/{id}/start',
  controlParty: 'POST /api/v1/parties/{id}/control',
  chatParty: 'POST /api/v1/parties/{id}/chat',
  leaveParty: 'POST /api/v1/parties/{id}/leave',
  partyEvents: 'GET /api/v1/parties/{id}/events',
  preferences: 'GET /api/v1/me/preferences',
  setPreference: 'PUT /api/v1/me/preferences/{key}',
  resetPreference: 'DELETE /api/v1/me/preferences/{key}',
  browse: 'POST /api/v1/browse',
  browseFavorites: 'POST /api/v1/browse/favorites',
  people: 'GET /api/v1/people',
  personDetail: 'GET /api/v1/people/{id}',
  person: 'GET /api/v1/people/{id}/credits',
  genres: 'GET /api/v1/genres',
  genre: 'GET /api/v1/genres/{id}/items',
  collectionDetail: 'GET /api/v1/collections/{id}',
  createCollection: 'POST /api/v1/collections',
  updateCollection: 'PUT /api/v1/collections/{id}',
  deleteCollection: 'DELETE /api/v1/collections/{id}',
  addCollectionItem: 'POST /api/v1/collections/{id}/items',
  removeCollectionItem: 'DELETE /api/v1/collections/{id}/items/{itemId}',
  playlists: 'GET /api/v1/smart-playlists',
  playlist: 'GET /api/v1/smart-playlists/{id}',
  playlistItems: 'GET /api/v1/smart-playlists/{id}/items',
  createPlaylist: 'POST /api/v1/smart-playlists',
  updatePlaylist: 'PUT /api/v1/smart-playlists/{id}',
  deletePlaylist: 'DELETE /api/v1/smart-playlists/{id}',
  state: 'GET /api/v1/items/{id}/playback-state',
  snapshot: 'GET /api/v1/items/{id}/playback-sync',
  launch: 'POST /api/v1/items/{id}/playback-sync',
  sync: 'PUT /api/v1/items/{id}/playback-sync',
  progress: 'PUT /api/v1/items/{id}/playback-state',
  start: 'GET /api/v1/items/{id}/hls',
  stop: 'DELETE /api/v1/hls/{session_id}',
  asset: 'GET /api/v1/hls/{session_id}/{path}',
  tracks: 'GET /api/v1/items/{id}/subtitles',
  technical: 'GET /api/v1/items/{id}/technical-info',
  track: 'GET /api/v1/items/{id}/subtitles/{track_id}',
  markers: 'GET /api/v1/items/{item_id}/markers',
  next: 'GET /api/v1/items/{id}/next-up',
  login: 'POST /api/v1/auth/login',
  deviceStart: 'POST /api/v1/auth/device/start',
  devicePoll: 'POST /api/v1/auth/device/poll',
  viewer: 'GET /api/v1/auth/me',
  profile: 'PUT /api/v1/me/profile',
  stats: 'GET /api/v1/me/stats',
  sessions: 'GET /api/v1/me/sessions',
  revoke: 'DELETE /api/v1/me/sessions/{id}',
  logout: 'POST /api/v1/auth/logout',
  home: 'GET /api/v1/home',
  libraries: 'GET /api/v1/libraries',
  library: 'GET /api/v1/libraries/{id}/items',
  search: 'GET /api/v1/search',
  collections: 'GET /api/v1/collections',
  collection: 'GET /api/v1/collections/{id}/items',
  favorites: 'GET /api/v1/favorites',
  favorite: 'PUT /api/v1/favorites/{itemId}',
  unfavorite: 'DELETE /api/v1/favorites/{itemId}',
  item: 'GET /api/v1/items/{id}',
  show: 'GET /api/v1/shows/{id}',
  season: 'GET /api/v1/seasons/{id}',
  episodes: 'GET /api/v1/seasons/{id}/items',
} as const

export type Endpoint = typeof endpoints[keyof typeof endpoints]

export function resolveEndpoint(operation: Endpoint, id?: string, query = '', child?: string) {
  const [method, path] = operation.split(' ')
  if (!method || !path || id === '.' || id === '..') throw Error('Invalid operation')
  const parts = [id, child]
  const resource = path.replace(/\{\w+\}/g, () => {
    const part = parts.shift()
    if (!part || part === '.' || part === '..') throw Error('Invalid resource ID')
    return encodeURIComponent(part)
  })
  return { method, path: resource + query }
}
