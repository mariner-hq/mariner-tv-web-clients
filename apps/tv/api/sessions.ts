import * as v from 'valibot'
import * as endpoints from './operations.ts'
import type { identity } from './session.ts'
import type { transport } from './transport.ts'

const label = v.nullish(v.string())
const session = v.object({
  id: v.string(), is_current: v.boolean(), device_name: label, device_label: label,
  browser: label, platform: label, last_seen_at: v.number(), expires_at: v.number(),
})
type Client = ReturnType<typeof transport>

export async function confirmedAccount(client: Client, account: ReturnType<typeof identity>) {
  const { id, username } = await account.read(account.viewer, endpoints.viewer)
  if (id !== account.viewerId) throw Error('Account changed')
  return { id, username, async revokeAll() {
    const response = await client.request(endpoints.logoutAll, { expectedUser: id })
    if (response.status !== 204) throw Error('Sign out unconfirmed')
  } }
}

export async function sessionRows<S extends v.GenericSchema>(client: Client, row: S) {
  const rows: v.InferOutput<S>[] = []
  const items = v.array(row)
  const page = v.object({ items, has_more: v.boolean(), offset: v.number() })
  for (;;) {
    const query = rows.length ? `?offset=${String(rows.length)}&limit=100` : ''
    const response = await client.request(endpoints.sessions, { query })
    const data: unknown = await client.timed(response.json())
    if (!rows.length && Array.isArray(data)) return v.parse(items, data)
    const result = v.parse(page, data)
    if (result.offset !== rows.length || (result.has_more && !result.items.length)) throw Error('Invalid session page')
    rows.push(...result.items)
    if (!result.has_more) return rows
  }
}

export async function activeSessions(client: Client) {
  const rows = await sessionRows(client, session)
  return rows.filter(row => row.is_current || row.expires_at * 1000 > Date.now())
}

export type Login = Awaited<ReturnType<typeof activeSessions>>[number]

export async function revoke(client: Client, login: Login) {
  if (login.is_current) throw Error('Use sign out on this TV')
  await client.request(endpoints.revoke, { id: login.id })
}
