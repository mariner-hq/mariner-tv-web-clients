import type * as endpoints from './operations.ts'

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
