import * as v from 'valibot'
import * as endpoints from './operations.ts'
import { proxyOrigin, serverOrigin, transport } from './transport.ts'

const text = v.pipe(v.string(), v.nonEmpty())
const profile = v.object({ id: text, display_name: v.string(), kind: v.nullish(v.string()), theme_id: v.nullish(v.string()),
  avatar_key: v.nullish(v.string()), max_content_rating: v.nullish(v.string()) })
const viewer = v.object({
  id: text, username: text, profile,
})

export function identity({ read }: ReturnType<typeof transport>, viewerId: string) {
  return { viewerId, viewer, profile, read }
}
const credentials = v.object({ origin: text, token: text, id: text })
type Saved = v.InferOutput<typeof credentials>
export interface Session extends Saved {
  user: v.InferOutput<typeof viewer>
}

const key = 'mariner.session.v1'

export function remember(session?: Saved) {
  try {
    if (!session) {
      try { localStorage.removeItem(key) } catch { /* Try overwriting below. */ }
      if (localStorage.getItem(key)) localStorage.setItem(key, '')
      return !localStorage.getItem(key)
    }
    const { id, origin, token } = session
    const value = JSON.stringify({ id, origin, token })
    localStorage.setItem(key, value)
    return localStorage.getItem(key) === value
  } catch {
    return false
  }
}

export function savedSession() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    const saved = v.parse(credentials, value)
    if (serverOrigin(saved.origin) !== saved.origin || (proxyOrigin && proxyOrigin !== saved.origin)) return
    return saved
  } catch {
    return undefined
  }
}

export async function restore(saved: Saved): Promise<Session> {
  const user = await transport(saved.origin, saved.token).read(viewer, endpoints.viewer)
  if (user.id !== saved.id) throw new Error('Viewer changed')
  return { ...saved, user }
}

export async function authentication(origin: string, response: Response): Promise<Session> {
  const { user, token } = v.parse(v.object({ user: viewer, token: text }), await transport(origin).timed(response.json()))
  return { user, id: user.id, origin, token }
}

export async function login(origin: string, username: string, password: string) {
  return authentication(origin, await transport(origin).request(endpoints.login, { body: { username, password } }))
}

export async function logout({ origin, token }: Session) {
  await transport(origin, token).request(endpoints.logout)
}
