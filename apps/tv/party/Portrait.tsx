import { isAvatar } from '../account/avatar.ts'

export function Portrait({ name, avatar }: { name: string; avatar?: string | null | undefined }) {
  const initials = name.trim().split(/\s+/, 2).map(word => Array.from(word)[0]).join('')
  return <span class="party-portrait" aria-hidden="true">
    {isAvatar(avatar) ? <img src={`avatars/${avatar}.webp`} alt="" decoding="async" /> : <bdi>{initials}</bdi>}
  </span>
}
