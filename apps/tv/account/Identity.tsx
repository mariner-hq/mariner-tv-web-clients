import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Session } from '../api/session.ts'
import { saveProfile } from '../api/profile.ts'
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
      update(await saveProfile(viewer.identity, profile.id, { display_name: input.current.value.trim() }))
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
  const { max_content_rating: rating } = props.profile
  return <>
    {props.editing && <EditName {...props} />}
    {rating && <small>{l.limit}: {rating}</small>}
  </>
}
