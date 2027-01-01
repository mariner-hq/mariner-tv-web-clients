import * as v from 'valibot'
import * as endpoints from './operations.ts'
import type { identity } from './session.ts'

type Client = ReturnType<typeof identity>
type Edit = { display_name: string } | { avatar_key: string | null } | { theme_id: string | null }

export async function saveProfile(client: Client, id: string, edit: Edit) {
  const { read, profile } = client
  // The profile write replaces both fields. Keep the latest value of the unedited one.
  const { display_name, avatar_key } = await currentProfile(client, id)
  if ('display_name' in edit && avatar_key === undefined) throw Error('Missing avatar')
  const saved = 'theme_id' in edit
    ? await read(profile, endpoints.theme, { body: edit })
    : await read(profile, endpoints.profile, { body: { display_name, avatar_key, ...edit } })
  if (saved.id !== id || !confirmed(saved, edit)) throw Error('Unconfirmed profile change')
  return saved
}

function confirmed(saved: v.InferOutput<Client['profile']>, edit: Edit) {
  if ('display_name' in edit) return saved.display_name === edit.display_name
  if ('avatar_key' in edit) return saved.avatar_key === edit.avatar_key
  return saved.theme_id === edit.theme_id
}

export function watchStats({ read }: Client) {
  return read(v.object({
    total_watched_seconds: v.number(), total_plays: v.number(), total_completed_items: v.number(),
    monthly: v.nullish(v.array(v.object({ month: v.string(), watched_seconds: v.number() }))),
  }), endpoints.stats)
}

async function currentProfile({ read, viewer, viewerId }: Client, id: string) {
  const user = await read(viewer, endpoints.viewer)
  if (user.id !== viewerId || user.profile.id !== id) throw Error('Profile changed')
  return user.profile
}

export function themes({ read }: Client) {
  return read(v.array(v.object({
    id: v.string(), name: v.string(), description: v.nullish(v.string()),
  })), endpoints.themes)
}

export async function changePassword({ read }: Client, current: string, next: string) {
  const body = { current_password: current, new_password: next }
  const result = await read(v.object({ status: v.string() }), endpoints.password, { body })
  if (result.status !== 'password_changed') throw Error('Unconfirmed change')
}
