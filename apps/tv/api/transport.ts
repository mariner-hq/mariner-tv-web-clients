import { safeParse, type GenericSchema, type InferOutput } from 'valibot'
import { resolveEndpoint, type Endpoint } from './endpoints.ts'

export class RequestError extends Error {
  constructor(status: number) {
    super('Mariner request failed')
    this.status = status
  }
  readonly status: number
}

export function serverOrigin(address: string) {
  const url = new URL(address.trim())
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) throw new RequestError(400)
  return url.origin
}

export const proxyOrigin = document.querySelector<HTMLMetaElement>('meta[name="server"]')?.content

function sender(origin: string, token?: string, expired?: () => void) {
  const base = origin === proxyOrigin ? location.origin : serverOrigin(origin)
  async function send(path: string, method: string, body?: unknown) {
    const url = new URL(path, base)
    if (url.origin !== base || !url.pathname.startsWith('/api/v1/')) throw new RequestError(400)
    const headers = new Headers()
    if (origin === proxyOrigin) headers.set('X-TV-Upstream', origin)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    if (body) headers.set('Content-Type', 'application/json')
    const response = await fetch(url.href, {
      method, headers, body: body ? JSON.stringify(body) : null,
      redirect: 'error', credentials: 'omit', cache: 'no-store',
    })
    if (response.status === 401) expired?.()
    if (!response.ok) throw new RequestError(response.status)
    return response
  }

  return { send, base }
}

export function transport(origin: string, token?: string, expired?: () => void) {
  const { send, base } = sender(origin, token, expired)
  async function timed<T>(operation: Promise<T>) {
    let timer: number | undefined
    try {
      return await Promise.race([operation, new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => { reject(new RequestError(408)) }, 15000)
      })])
    } finally {
      window.clearTimeout(timer)
    }
  }

  function request(endpoint: Endpoint, options: { id?: string; child?: string; query?: string; body?: unknown } = {}) {
    const { method, path } = resolveEndpoint(endpoint, options.id, options.query, options.child)
    return timed(send(path, method, options.body))
  }

  async function image(path: string) {
    if (!/^\/api\/v1\/(items|shows|seasons)\/[\w-]+\/images\/(poster|backdrop|still)$/.test(path)
      && !/^\/api\/v1\/people\/[\w-]+\/images\/headshot$/.test(path)) {
      throw new RequestError(400)
    }
    const blob = await timed(send(path, 'GET').then(response => response.blob()))
    if (!blob.type.startsWith('image/') || blob.size > 12 * 1024 * 1024) throw new RequestError(502)
    return blob
  }

  async function read<S extends GenericSchema>(
    schema: S, endpoint: Endpoint, options?: Parameters<typeof request>[1],
  ): Promise<InferOutput<S>> {
    const response = await request(endpoint, options)
    const result = safeParse(schema, await timed(response.json()))
    if (!result.success) throw new RequestError(502)
    return result.output
  }
  function asset(session: string, address: string) {
    const url = new URL(address, base)
    if (url.origin !== base || !url.pathname.startsWith(`/api/v1/hls/${session}/`) ||
      !/^\/api\/v1\/hls\/[\w-]+\/(?:[\w-]+\/)*[\w.-]+\.(m3u8|ts|m4s|mp4)$/.test(url.pathname)) {
      throw new RequestError(400)
    }
    return timed(send(url.pathname, 'GET'))
  }
  return { request, read, image, asset, base, timed }
}
