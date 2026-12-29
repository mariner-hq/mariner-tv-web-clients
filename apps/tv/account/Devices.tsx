import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { linkedDevices, changeDevice, type Device, type Change } from '../api/devices.ts'
import type { Viewer } from '../browse/viewer.ts'
import { strings as s } from '../strings.ts'
import { labels as l } from './options.ts'
import { localTime, Popup } from './Popup.tsx'

type Client = Viewer['media']['client']
type Edit = { device: Device; action: 'rename' | 'merge' | 'remove' }

function name(device: Device) {
  return device.name || device.label || device.model || [device.browser, device.platform].filter(Boolean).join(' · ') || s.device
}

function Summary({ device }: { device: Device }) {
  return <strong><span>{name(device)}</span> {device.current && <b>· {l.current}</b>}
    <small>{l.seen} · {localTime(device.last_seen_at)}</small>
    <small>{l.active}: {device.active_session_count}</small>
  </strong>
}

interface EditorProps extends Edit {
  client: Client
  rows: Device[]
  done: (refresh: boolean, id: string) => void
}

function ActionNote({ action, target }: { action: Edit['action']; target: Device | undefined }) {
  if (action === 'remove') return <p>{l.removeNote}</p>
  if (action !== 'merge') return null
  return <><p>{l.mergeNote}</p>{target && <Summary device={target} />}</>
}

function Editor({ device, action, rows, client, done }: EditorProps) {
  const [target, choose] = useState<Device>()
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => { (input.current ?? cancel.current)?.focus() }, [target])
  function back() {
    if (busy) return
    fail(false)
    if (target) choose(undefined)
    else done(false, device.id)
  }
  async function save(change: Change) {
    if (busy) return
    wait(true)
    fail(false)
    try {
      await changeDevice(client, device, change)
      done(true, target?.id ?? device.id)
    } catch { fail(true); wait(false) }
  }
  return <>
    <h2>{l[action]} · {name(device)}</h2>
    <ActionNote action={action} target={target} />
    <div data-row="sessions">
      <button data-dismiss ref={cancel} onClick={back}>{s.cancel}</button>
      {action === 'remove' && <button onClick={() => { void save({ revoke: true }) }}>{l.remove}</button>}
      {target && <button onClick={() => { void save({ into: target }) }}>{l.merge}</button>}
    </div>
    {action === 'rename' && <form data-row="name" onSubmit={event => {
      event.preventDefault()
      if (input.current) void save({ name: input.current.value })
    }}>
      <input ref={input} aria-label={l.rename} maxLength={100} defaultValue={device.name ?? ''} placeholder={device.label ?? ''} />
      <button>{l.save}</button>
      <button type="button" onClick={() => { void save({ name: '' }) }}>{l.reset}</button>
    </form>}
    {action === 'merge' && !target && rows.filter(row => row.id !== device.id).map(row =>
      <section key={row.id} data-row="target"><Summary device={row} />
        <button onClick={() => { choose(row) }}>{l.keep}</button>
      </section>)}
    {busy && <p role="status">{s.loading}</p>}
    {failed && <p role="alert">{s.changeFailed}</p>}
  </>
}

function DeviceRow({ device, merge, edit }: { device: Device; merge: boolean; edit: (edit: Edit) => void }) {
  const actions: Edit['action'][] = ['rename']
  if (!device.protected) {
    if (merge) actions.push('merge')
    actions.push('remove')
  }
  return <section data-row="device">
    <Summary device={device} />
    {actions.map(action => <button key={action} data-device={device.id} data-action={action}
      onClick={() => { edit({ device, action }) }}>{l[action]}</button>)}
  </section>
}

function List({ client, close }: { client: Client; close: () => void }) {
  const [rows, set] = useState<Device[]>()
  const [edit, select] = useState<Edit>()
  const [attempt, retry] = useState(0)
  const [failed, fail] = useState(false)
  const restore = useRef<{ id: string; action: Edit['action'] }>()
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    let active = true
    fail(false)
    void linkedDevices(client).then(result => { if (active) set(result) }, () => { if (active) fail(true) })
    return () => { active = false }
  }, [client, attempt])
  useLayoutEffect(() => {
    if (edit) return
    const buttons = Array.from(panel.current?.querySelectorAll('button') ?? [])
    const saved = restore.current
    const row = buttons.find(button => button.dataset.device === saved?.id && button.dataset.action === saved?.action)
    const focus = row ?? buttons[0]
    focus?.focus()
  }, [edit, rows, failed])
  function done(refresh: boolean, id: string) {
    restore.current = { id, action: refresh || !edit ? 'rename' : edit.action }
    select(undefined)
    if (refresh) { set(undefined); retry(attempt + 1) }
  }
  return <div class="panel" ref={panel}>
    {edit && rows ? <Editor {...edit} rows={rows} client={client} done={done} /> : <>
      <h2>{l.devices}</h2>
      <div data-row="sessions">
        <button data-dismiss onClick={close}>{s.back}</button>
        {failed && <button onClick={() => { retry(attempt + 1) }}>{s.retry}</button>}
      </div>
      {failed && <p role="alert">{s.failed}</p>}
      {!failed && !rows && <p role="status">{s.loading}</p>}
      {rows?.length === 0 && <p>{s.empty}</p>}
      {rows?.map(device => <DeviceRow key={device.id} device={device} merge={rows.length > 1} edit={select} />)}
    </>}
  </div>
}

export function Devices({ viewer }: { viewer: Viewer }) {
  return <Popup label={l.devices}>{close => <List client={viewer.media.client} close={close} />}</Popup>
}
