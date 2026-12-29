import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Session } from '../api/session.ts'
import type { Navigation } from '../browse/navigation.ts'
import type { Viewer } from '../browse/viewer.ts'
import { strings as s } from '../strings.ts'
import { labels as l } from './options.ts'

export interface IdentityProps {
  profile: Session['user']['profile']
  update: (profile: Session['user']['profile']) => void
  nav: Navigation
  viewer: Viewer
}

function EditName({ nav, viewer, profile, update, close }: IdentityProps & { close: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [failed, fail] = useState(false)
  useLayoutEffect(() => {
    input.current?.focus()
    return () => { document.querySelector<HTMLButtonElement>('[data-key=identity]')?.focus() }
  }, [])
  async function save() {
    if (!input.current || nav.busy.current) return
    nav.busy.current = true
    fail(false)
    try {
      update(await viewer.identity.rename(profile.id, input.current.value.trim()))
      close()
    } catch { fail(true) }
    finally { nav.busy.current = false }
  }
  return <form data-row="name" onSubmit={event => { event.preventDefault(); void save() }}>
    <input aria-label={l.name} ref={input} defaultValue={profile.display_name} maxLength={64} />
    <button>{l.save}</button>
    <button type="button" onClick={() => { if (!nav.busy.current) close() }}>{s.cancel}</button>
    {failed && <p role="alert">{s.changeFailed}</p>}
  </form>
}

export function Identity(props: IdentityProps & { editing: boolean; close: () => void }) {
  const [stats, set] = useState<Awaited<ReturnType<Viewer['identity']['stats']>>>()
  useEffect(() => {
    let active = true
    void props.viewer.identity.stats().then(value => { if (active) set(value) }).catch(() => undefined)
    return () => { active = false }
  }, [props.viewer])
  const { max_content_rating: rating } = props.profile
  return <>
    {props.editing && <EditName {...props} />}
    {rating && <small>{l.limit}: {rating}</small>}
    {stats && <div class="stats">
      <span>{l.hours} <b>{Math.round(stats.total_watched_seconds / 360) / 10}</b></span>
      <span>{l.plays} <b>{stats.total_plays}</b></span>
      <span>{l.completed} <b>{stats.total_completed_items}</b></span>
    </div>}
  </>
}
