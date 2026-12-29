import * as v from 'valibot'
import { endpoints } from './endpoints.ts'
import { proxyOrigin, serverOrigin, transport } from './transport.ts'

const text = v.pipe(v.string(), v.nonEmpty())
const viewer = v.object({
  id: text, username: text,
  profile: v.object({ id: text, display_name: v.string(), theme_id: v.nullish(v.string()) }),
})
const credentials = v.object({ origin: text, token: text, id: text })
type Saved = v.InferOutput<typeof credentials>
export interface Session extends Saved {
  user: v.InferOutput<typeof viewer>
}

const key = 'mariner.session.v1'

export function remember(session?: Saved) {
  try {
    if (!session) localStorage.removeItem(key)
    else {
      const { id, origin, token } = session
      localStorage.setItem(key, JSON.stringify({ id, origin, token }))
    }
    return true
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

export async function login(origin: string, username: string, password: string): Promise<Session> {
  const { user, token } = await transport(origin).read(
    v.object({ user: viewer, token: text }), endpoints.login, { body: { username, password } })
  return { user, id: user.id, origin, token }
}

export async function logout({ origin, token }: Session) {
  await transport(origin, token).request(endpoints.logout)
}
