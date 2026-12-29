import { useState } from 'preact/hooks'
import { changePassword } from '../api/profile.ts'
import { RequestError } from '../api/transport.ts'
import { strings as s } from '../strings.ts'
import type { IdentityProps } from './Identity.tsx'
import { labels as l } from './options.ts'
import { Popup } from './Popup.tsx'

type Props = Pick<IdentityProps, 'viewer' | 'nav'> & { origin: string }

function message(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 401) return l.incorrect
    if (error.status === 422) return l.short
    if (error.status === 429) return l.later
  }
  return s.changeFailed
}

function Editor({ viewer, nav, origin, close }: Props & { close: () => void }) {
  const [error, fail] = useState('')
  const [done, finish] = useState(false)
  const [busy, wait] = useState(false)
  async function save(form: HTMLFormElement) {
    if (nav.busy.current) return
    const data = new FormData(form)
    const next = data.get('next')
    const current = data.get('current')
    if (typeof next !== 'string' || typeof current !== 'string') return
    if (next !== data.get('repeat')) { fail(l.mismatch); return }
    nav.busy.current = true
    wait(true)
    fail('')
    try {
      await changePassword(viewer.identity, current, next)
      form.querySelector<HTMLButtonElement>('[data-dismiss]')?.focus()
      finish(true)
    } catch (reason) { fail(message(reason)) }
    finally { nav.busy.current = false; wait(false) }
  }
  return <form class="panel password" autoComplete="off" onSubmit={event => {
    event.preventDefault()
    void save(event.currentTarget)
  }}>
    <div data-row="sessions">
      <button type="button" data-dismiss onClick={() => { if (!nav.busy.current) close() }}>{s.back}</button>
      <strong>{l.password}</strong>
    </div>
    {done ? <p role="status">{l.saved}</p> : <>
      {origin.startsWith('http:') && <aside>{s.http}</aside>}
      <p>{l.revoke}</p>
      <label data-row="current">{l.currentPassword}<input type="password" name="current" required /></label>
      <label data-row="next">{l.newPassword}<input type="password" name="next" required /></label>
      <label data-row="repeat">{l.confirm}<input type="password" name="repeat" required /></label>
      {error && <span role="alert">{error}</span>}
      <div data-row="submit"><button aria-busy={busy}>{busy ? l.saving : l.save}</button></div>
    </>}
  </form>
}

export function Password(props: Props) {
  return <Popup label={l.password}>{close => <Editor {...props} close={close} />}</Popup>
}
