import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { activeSessions, confirmedAccount, revoke, type Login } from '../api/sessions.ts'
import type { Viewer } from '../browse/viewer.ts'
import { strings as s } from '../strings.ts'
import { localTime, Popup } from './Popup.tsx'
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
  const date = localTime(login.last_seen_at)
  return <section data-row="login">
    <strong>{description(login)}<small>{l.seen} · {date}</small></strong>
    {login.is_current ? <span>{l.current}</span> : <button onClick={confirm}>{s.signOut}</button>}
  </section>
}

function Status({ failed, error, loading }: { failed: boolean; error: boolean; loading: boolean }) {
  if (failed || error) return <p role="alert">{failed ? s.failed : s.changeFailed}</p>
  return loading ? <p role="status">{s.loading}</p> : null
}

interface Props { viewer: Viewer; revoked: () => void }

function Everywhere({ viewer, revoked, close }: Props & { close: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null)
  const [account, set] = useState<Awaited<ReturnType<typeof confirmedAccount>>>()
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  useLayoutEffect(() => {
    let active = true
    void confirmedAccount(viewer.media.client, viewer.identity).then(
      data => { if (active) set(data) }, () => { if (active) fail(true) })
    return () => { active = false }
  }, [viewer])
  async function submit() {
    if (busy || failed || !account) return
    cancel.current?.focus()
    wait(true)
    try { await account.revokeAll(); revoked() }
    catch { wait(false); fail(true) }
  }
  return <div class="panel">
    <h2>{l.everywhere}?</h2>
    {account && <p><bdi>{account.username}</bdi> · <bdi>{account.id}</bdi></p>}
    {failed && <p role="alert">{l.reconfirm}</p>}
    <div data-row="everywhere">
      <button data-dismiss ref={cancel} onClick={() => { if (!busy) close() }}>{s.cancel}</button>
      {account && !failed && <button onClick={() => { void submit() }}>{busy ? s.working : l.everywhere}</button>}
    </div>
  </div>
}

function List({ viewer, revoked, close }: Props & { close: () => void }) {
  const client = viewer.media.client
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
      <button data-dismiss ref={back} onClick={dismiss}>{target ? s.cancel : s.back}</button>
      {target && <button aria-busy={busy} onClick={() => { void signOut() }}>{busy ? s.working : s.signOut}</button>}
      {failed && <button onClick={reload}>{s.retry}</button>}
      {!target && rows && <Popup label={l.everywhere}>{dismissAll =>
        <Everywhere viewer={viewer} revoked={revoked} close={dismissAll} />}</Popup>}
    </div>
    <Status failed={failed} error={error} loading={!rows} />
    {!target && rows?.map(row => <LoginRow key={row.id} login={row} confirm={() => { confirm(row) }} />)}
  </div>
}

export function Sessions(props: Props) {
  return <Popup label={l.sessions}>{close => <List {...props} close={close} />}</Popup>
}
