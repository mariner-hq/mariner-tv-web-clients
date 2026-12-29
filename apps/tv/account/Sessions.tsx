import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { activeSessions, revoke, type Login } from '../api/sessions.ts'
import type { Viewer } from '../browse/viewer.ts'
import { strings as s } from '../strings.ts'
import { remoteCode } from '../remote.ts'
import { labels as l } from './options.ts'

type Client = Viewer['media']['client']

function description(row: Login) {
  return row.device_name || row.device_label || [row.browser, row.platform].filter(Boolean).join(' · ') || s.device
}

function useLogins(client: Client) {
  const [rows, set] = useState<Login[]>()
  const [attempt, retry] = useState(0)
  const [failed, fail] = useState(false)
  useLayoutEffect(() => {
    let active = true
    fail(false)
    void activeSessions(client).then(result => { if (active) set(result) }, () => { if (active) fail(true) })
    return () => { active = false }
  }, [client, attempt])
  return { rows, failed, reload: () => { retry(attempt + 1) },
    remove: (id: string) => { set(rows?.filter(row => row.id !== id)) } }
}

function LoginRow({ login, confirm }: { login: Login; confirm: () => void }) {
  const date = new Date(login.last_seen_at * 1000).toLocaleString(document.documentElement.lang)
  return <section data-row="login">
    <strong>{description(login)}<small>{l.seen} · {date}</small></strong>
    {login.is_current ? <span>{l.current}</span> : <button onClick={confirm}>{s.signOut}</button>}
  </section>
}

function Status({ failed, error, loading }: { failed: boolean; error: boolean; loading: boolean }) {
  if (failed || error) return <p role="alert">{failed ? s.failed : s.changeFailed}</p>
  return loading ? <p role="status">{s.loading}</p> : null
}

function List({ client, close }: { client: Client; close: () => void }) {
  const { rows, failed, reload, remove } = useLogins(client)
  const [target, confirm] = useState<Login>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const back = useRef<HTMLButtonElement>(null)
  function dismiss() {
    if (busy) return
    if (target) { confirm(undefined); fail(false) }
    else close()
  }
  useLayoutEffect(() => {
    back.current?.focus()
    const handle = (event: KeyboardEvent) => {
      if (![27, 461, 10009].includes(remoteCode(event))) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) dismiss()
    }
    document.addEventListener('keydown', handle, true)
    return () => { document.removeEventListener('keydown', handle, true) }
  }, [target, busy, failed])
  async function signOut() {
    if (busy || !target) return
    wait(true)
    try {
      await revoke(client, target)
      remove(target.id)
      confirm(undefined)
      fail(false)
    } catch { fail(true) }
    finally { wait(false) }
  }
  return <div class="panel">
    <h2>{target ? `${s.signOut} · ${description(target)}?` : l.sessions}</h2>
    <div data-row="sessions">
      <button ref={back} onClick={dismiss}>{target ? s.cancel : s.back}</button>
      {target && <button aria-busy={busy} onClick={() => { void signOut() }}>{busy ? s.working : s.signOut}</button>}
      {failed && <button onClick={reload}>{s.retry}</button>}
    </div>
    <Status failed={failed} error={error} loading={!rows} />
    {!target && rows?.map(row => <LoginRow key={row.id} login={row} confirm={() => { confirm(row) }} />)}
  </div>
}

export function Sessions({ viewer }: { viewer: Viewer }) {
  const [open, show] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    if (open) {
      popup.current?.showModal()
      popup.current?.querySelector<HTMLButtonElement>('button')?.focus()
    }
  }, [open])
  function close() {
    popup.current?.close()
    show(false)
    trigger.current?.focus()
  }
  return <>
    <button ref={trigger} aria-haspopup="dialog" onClick={() => { show(true) }}>{l.sessions}</button>
    {open && <dialog class="sessions" aria-label={l.sessions} ref={popup} onCancel={close}>
      <List client={viewer.media.client} close={close} />
    </dialog>}
  </>
}
