import { literal, object, safeParse, type GenericSchema, type InferOutput } from 'valibot'
import * as endpoints from './operations.ts'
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
const unknownEndpoint = object({ code: literal('not_found'), message: literal('endpoint not found') })

function sender(origin: string, token?: string, expired?: () => void) {
  const base = origin === proxyOrigin ? location.origin : serverOrigin(origin)
  function requestHeaders(body: unknown, expectedUser?: string) {
    const headers = new Headers()
    if (origin === proxyOrigin) headers.set('X-TV-Upstream', origin)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    if (expectedUser) headers.set('X-Mariner-Expected-User', expectedUser)
    if (body) headers.set('Content-Type', 'application/json')
    return headers
  }
  async function send(path: string, method: string, body?: unknown, signal?: AbortSignal, expectedUser?: string) {
    const url = new URL(path, base)
    if (url.origin !== base || !url.pathname.startsWith('/api/v1/')) throw new RequestError(400)
    const response = await fetch(url.href, {
      method, headers: requestHeaders(body, expectedUser), body: body ? JSON.stringify(body) : null,
      redirect: 'error', credentials: 'omit', cache: 'no-store', signal: signal ?? null,
    })
    if (expiredResponse(response.status, path)) expired?.()
    if (!response.ok) await rejectResponse(path, response)
    return response
  }

  function mediaHead(address: string) {
    if (new URL(address).origin !== base) throw new RequestError(400)
    return fetch(address, { method: 'HEAD', credentials: 'omit', redirect: 'error', cache: 'no-store' })
  }
  return { send, base, mediaHead }
}

export class MissingEndpoint extends RequestError {}

async function rejectResponse(path: string, response: Response) {
  if (response.status === 404 && path.endsWith('/playback-grants')) {
    const body: unknown = await response.json().catch(() => null)
    if (safeParse(unknownEndpoint, body).success) throw new MissingEndpoint(404)
  }
  throw new RequestError(response.status)
}

function expiredResponse(status: number, path: string) {
  // Password changes also return 401 for a wrong current password.
  return (status === 401 && path !== resolveEndpoint(endpoints.password).path && !/^\/api\/v1\/playback-grants\/[^/]+\/renew$/.test(path)) ||
    (status === 409 && path.endsWith('/playback-sync'))
}

function imageRoute(path: string) {
  return /^\/api\/v1\/(items|shows|seasons)\/[\w-]+\/images\/(poster|backdrop|still)$/.test(path)
    || /^\/api\/v1\/people\/[\w-]+\/images\/headshot$/.test(path)
}

function artworkReader(send: ReturnType<typeof sender>['send']) {
  let thumbnails = true
  return async (path: string, signal?: AbortSignal) => {
    if (!imageRoute(path)) throw new RequestError(400)
    // The spotlight and its focused tile share the same full backdrop.
    if (thumbnails && !path.endsWith('/backdrop')) {
      try { return await send(`${path}?size=thumb`, 'GET', undefined, signal) }
      catch (error) {
        if (!(error instanceof RequestError) || ![400, 404, 503].includes(error.status) || signal?.aborted) throw error
        // A missing derivative can be specific to one source image.
        if (error.status === 400) thumbnails = false
      }
    }
    return send(path, 'GET', undefined, signal)
  }
}

export function transport(origin: string, token?: string, expired?: () => void) {
  let revision = 0
  const { send, base, mediaHead } = sender(origin, token, expired)
  async function timed<T>(operation: Promise<T>, abort?: () => void) {
    let timer: number | undefined
    try {
      return await Promise.race([operation, new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => { reject(new RequestError(408)); abort?.() }, 15000)
      })])
    } finally {
      window.clearTimeout(timer)
    }
  }

  async function request(endpoint: Endpoint, options: { id?: string; child?: string; query?: string; body?: unknown; expectedUser?: string } = {}) {
    const { method, path } = resolveEndpoint(endpoint, options.id, options.query, options.child)
    const reads: Endpoint[] = [endpoints.browse, endpoints.browseFavorites, endpoints.previewCaption, endpoints.snapshots]
    const changes = method !== 'GET' && !reads.includes(endpoint)
    // Discard both existing pages and reads that race the write.
    if (changes || endpoint === endpoints.start) revision++
    const controller = typeof AbortController === 'undefined' ? undefined : new AbortController()
    const response = await timed(send(path, method, options.body, controller?.signal, options.expectedUser), () => { controller?.abort() })
    if (changes) revision++
    return response
  }

  const artwork = artworkReader(send)
  async function image(path: string, signal?: AbortSignal) {
    const blob = await timed(artwork(path, signal).then(response => response.blob()))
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
  function asset(session: string, address: string, signal?: AbortSignal) {
    const url = new URL(address, base)
    if (url.origin !== base || !url.pathname.startsWith(`/api/v1/hls/${session}/`) ||
      !/^\/api\/v1\/hls\/[\w-]+\/(?:[\w-]+\/)*[\w.-]+\.(m3u8|ts|m4s|mp4)$/.test(url.pathname)) {
      throw new RequestError(400)
    }
    return timed(send(url.pathname, 'GET', undefined, signal))
  }
  return { request, read, image, asset, mediaHead, base, timed, revision: () => revision }
}
