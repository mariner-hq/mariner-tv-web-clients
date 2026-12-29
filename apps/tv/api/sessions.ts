import * as v from 'valibot'
import { endpoints } from './endpoints.ts'
import type { transport } from './transport.ts'

const label = v.nullish(v.string())
const sessions = v.array(v.object({
  id: v.string(), is_current: v.boolean(), device_name: label, device_label: label,
  browser: label, platform: label, last_seen_at: v.number(), expires_at: v.number(),
}))
type Client = ReturnType<typeof transport>

export async function activeSessions(client: Client) {
  const rows = await client.read(sessions, endpoints.sessions)
  return rows.filter(row => row.is_current || row.expires_at * 1000 > Date.now())
}

export type Login = Awaited<ReturnType<typeof activeSessions>>[number]

export async function revoke(client: Client, login: Login) {
  if (login.is_current) throw Error('Use sign out on this TV')
  await client.request(endpoints.revoke, { id: login.id })
}
