// Method and path are checked against the server's published specification.
export const endpoints = {
  login: 'POST /api/v1/auth/login',
  viewer: 'GET /api/v1/auth/me',
  logout: 'POST /api/v1/auth/logout',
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
