// Method and path are checked against the server's published specification.
export const endpoints = {
  login: 'POST /api/v1/auth/login',
  viewer: 'GET /api/v1/auth/me',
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

export function resolveEndpoint(operation: Endpoint, id?: string, query = '') {
  const [method, path] = operation.split(' ')
  if (!method || !path || id === '.' || id === '..') throw Error('Invalid operation')
  const resource = path.replace(/\{\w+\}/, () => {
    if (!id) throw Error('Missing resource ID')
    return encodeURIComponent(id)
  })
  return { method, path: resource + query }
}
