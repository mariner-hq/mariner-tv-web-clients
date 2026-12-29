import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { parties, type Parties, type Room } from '../api/party.ts'
import type { Playback } from '../api/playback.ts'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'
import { social } from './social.ts'
import { Icon } from '../Icon.tsx'
import { focusControl } from '../remote.ts'
import { together } from './title.ts'
import { useRoom } from './events.ts'
import { Live } from './Live.tsx'
import { Picker, type Sources } from './Picker.tsx'
import { feedback, supported, unsupported } from './feedback.ts'

interface Props extends Sources {
  media: Playback
  viewer: string
  item: string | undefined
  close: () => void
  contrast: boolean
}
interface Member extends Props { api: Parties; initial: Room }
type List = Awaited<ReturnType<Parties['list']>>

function useDirectory(api: Parties) {
  const [rooms, show] = useState<List>()
  const [error, fail] = useState('')
  const [attempt, retry] = useState(0)
  useLayoutEffect(() => {
    let active = true
    if (!supported()) { fail(unsupported()); return }
    fail('')
    void api.list().then(rows => { if (active) show(rows) }, (cause: unknown) => { if (active) fail(feedback(cause, true)) })
    return () => { active = false }
  }, [api, attempt])
  return { rooms, error, refresh: () => { retry(attempt + 1) } }
}

interface DirectoryProps extends Props {
  api: Parties; enter: (request: Promise<Room>) => void; busy: boolean; message: string
}

function DirectoryStatus({ error, matches }: { error: string; matches: List | undefined }) {
  if (error) return <p role="alert">{error}</p>
  if (!matches) return <p>{s.loading}</p>
  return matches.length ? null : <p>{labels().empty}</p>
}

function Directory(props: DirectoryProps) {
  const { api, item, close, enter, contrast, busy, message } = props
  const { rooms, error, refresh } = useDirectory(api)
  const [picking, pick] = useState(false)
  const matches = rooms?.filter(room => !item || room.item_id === item)
  const l = labels()
  useLayoutEffect(() => {
    if (picking) return
    const active = document.activeElement
    if (active?.closest('.party') && !active.closest('[data-row=manage]')) return
    focusControl(document.querySelector<HTMLButtonElement>('.party button:enabled'))
  }, [rooms, error, picking, busy])
  const create = (id: string) => { if (!busy) enter(api.create(id)) }
  const status = busy ? <p class="party-notice" role="status">{s.working}</p> :
    message && <p class="party-notice" role="alert">{message}</p>
  const style = contrast ? 'browse party contrast' : 'browse party'
  if (picking) return <main class={style}>
    {status}
    <Picker catalog={props.catalog} discovery={props.discovery} create={create} close={() => { pick(false) }} />
  </main>
  return <main class={style}>
    <h1>{together()}</h1>
    {status}
    <div data-row="create"><button disabled={!rooms || !!error || busy}
      onClick={() => { if (item) create(item); else pick(true) }}><Icon name="add" /> {l.create}</button></div>
    {matches?.map(room => <div data-row="join" key={room.id}>
      <button disabled={!!error || busy} onClick={() => { enter(api.join(room.id)) }}>
        <strong>{l.join}</strong>
        <span><bdi>{room.item_title}</bdi><small><bdi>{room.created_by_name}</bdi></small></span>
        <em>{room.state === 'live' ? l.live : l.lobby}</em>
        <Icon name="profile" /> {room.seat_count}
      </button>
    </div>)}
    <DirectoryStatus error={error} matches={matches} />
    <div data-row="manage">
      <button onClick={refresh}>{error ? s.retry : s.refresh}</button>
      <button onClick={close}>{s.back}</button>
    </div>
  </main>
}

function readiness(room: Room, viewer: string) {
  const present = room.seats.filter(seat => seat.connected || seat.user_id === viewer)
  const count = present.filter(seat => seat.ready).length
  return { alone: present.length < 2, canStart: present.length >= 2 && count === present.length, count, total: present.length }
}

function Lobby({ room, api, viewer, close, contrast, set, offline }: Member & {
  room: Room; set: (room: Room) => void; offline: boolean
}) {
  const [busy, wait] = useState(false)
  const [failed, fail] = useState('')
  const blocked = offline || busy
  const ready = room.seats.find(seat => seat.user_id === viewer)?.ready
  const group = readiness(room, viewer)
  const l = labels()
  useLayoutEffect(() => {
    if (!document.activeElement?.closest('.party')) document.querySelector<HTMLButtonElement>('main button')?.focus()
  }, [group.canStart, offline])
  async function change(start: boolean) {
    if (blocked) return
    wait(true)
    fail('')
    try {
      const next = await (start ? api.start(room.id) : api.ready(room.id, !ready))
      set(next)
    } catch (error) { fail(feedback(error)) } finally { wait(false) }
  }
  return <main class={contrast ? 'browse party contrast' : 'browse party'}>
    <span class="eyebrow">{l.lobby}</span>
    <h1 dir="auto">{room.item_title}</h1>
    <div data-row="manage">
      <button aria-disabled={blocked} onClick={() => { void change(false) }}>{ready ? l.waiting : l.ready}</button>
      <button disabled={!group.canStart || blocked} onClick={() => { void change(true) }}>{l.start}</button>
      <button onClick={close}>{l.leave}</button>
    </div>
    {busy && <p role="status">{s.working}</p>}
    <p role="status">{l.ready} · {group.count}/{group.total}{group.alone && ` · ${l.minimum}`}</p>
    {offline && <p role="status">{l.reconnect}</p>}
    {failed && <p role="alert">{failed}</p>}
    <Seats room={room} viewer={viewer} />
  </main>
}

function Seats({ room, viewer }: { room: Room; viewer: string }) {
  return <section class="seats" aria-label={s.people}>
    {room.seats.map(seat => <div key={seat.user_id} class="seat" data-ready={String(seat.ready && seat.connected)}>
        <Icon name={seat.ready && seat.connected ? 'check' : 'profile'} />
        <span><bdi>{seat.display_name}</bdi> · {seatStatus(seat)}</span>
        {seat.user_id === viewer && <small>{social().you}</small>}
    </div>)}
  </section>
}

function seatStatus(seat: Room['seats'][number]) {
  if (!seat.connected) return social().away
  return seat.ready ? labels().ready : labels().waiting
}

function Unavailable({ close, message }: { close: () => void; message: string }) {
  useLayoutEffect(() => {
    document.querySelector<HTMLButtonElement>('main button')?.focus()
  }, [])
  return <main class="browse"><p role="alert">{message}</p>
    <div data-row="exit"><button onClick={close}>{s.back}</button></div>
  </main>
}

function Seat(props: Member) {
  const { room, set, offline, unavailable } = useRoom(props.api, props.initial, props.viewer)
  if (!room) return <Unavailable close={props.close} message={labels().ended} />
  if (unavailable || (room.state === 'live' && !room.transport?.session)) {
    return <Unavailable close={props.close} message={s.streamFailed} />
  }
  if (room.transport) return <Live {...props} room={room} timeline={room.transport} offline={offline} />
  return <Lobby {...props} room={room} set={set} offline={offline} />
}

export function Party(props: Props) {
  const api = useMemo(() => parties(props.media.client), [props.media])
  const [room, join] = useState<Room>()
  const [pending, wait] = useState(false)
  const [failed, fail] = useState('')
  const active = useRef(true)
  const seat = useRef<string>()
  function leave(id: string) { void api.leave(id).catch(() => undefined) }
  useLayoutEffect(() => () => {
    active.current = false
    if (seat.current) leave(seat.current)
  }, [api])
  function enter(request: Promise<Room>) {
    wait(true)
    fail('')
    void request.then(result => {
      if (!active.current) {
        leave(result.id)
        return
      }
      seat.current = result.id
      join(result)
    }, (error: unknown) => { wait(false); fail(feedback(error)) })
  }
  if (room) return <Seat {...props} api={api} initial={room} />
  return <Directory {...props} api={api} enter={enter} busy={pending} message={failed} />
}
