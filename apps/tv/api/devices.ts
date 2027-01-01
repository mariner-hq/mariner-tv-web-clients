import * as v from 'valibot'
import * as endpoints from './operations.ts'
import { sessionRows } from './sessions.ts'
import type { transport } from './transport.ts'

type Client = ReturnType<typeof transport>
const label = v.nullish(v.string())
const devices = v.array(v.object({
  id: v.string(), name: label, label, model: label, platform: label, browser: label,
  active_session_count: v.number(), last_seen_at: v.number(),
}))
const links = v.object({ is_current: v.boolean(), device_id: label })

async function currentDevice(client: Client) {
  const sessions = await sessionRows(client, links)
  return sessions.find(row => row.is_current)?.device_id
}

export async function linkedDevices(client: Client) {
  const [rows, current] = await Promise.all([
    client.read(devices, endpoints.devices), currentDevice(client).catch(() => undefined),
  ])
  return rows.map(row => ({ ...row, current: row.id === current,
    protected: current === undefined || row.id === current }))
}

export type Device = Awaited<ReturnType<typeof linkedDevices>>[number]
export type Change = { name: string } | { into: Device } | { revoke: true }

export async function changeDevice(client: Client, device: Device, change: Change) {
  const { id } = device
  if ('name' in change) {
    return client.request(endpoints.renameDevice, { id, body: { name: change.name.trim() || null } })
  }
  // A different client may have merged this TV since the list opened.
  const current = await currentDevice(client)
  if (current === undefined || current === id || device.protected) throw Error('Device unavailable')
  if ('into' in change) {
    if (change.into.id === id) throw Error('Select another device')
    return client.request(endpoints.mergeDevice, { id, body: { target_id: change.into.id } })
  }
  return client.request(endpoints.revokeDevice, { id })
}
