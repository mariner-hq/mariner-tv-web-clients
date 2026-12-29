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

interface Props {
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
  const [error, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useLayoutEffect(() => {
    let active = true
    fail(false)
    void api.list().then(rows => { if (active) show(rows) }, () => { if (active) fail(true) })
    return () => { active = false }
  }, [api, attempt])
  return { rooms, error, refresh: () => { retry(attempt + 1) } }
}

function Directory({ api, item, close, enter, contrast }: Props & { api: Parties; enter: (request: Promise<Room>) => void }) {
  const { rooms, error, refresh } = useDirectory(api)
  const matches = rooms?.filter(room => !item || room.item_id === item)
  const l = labels()
  useLayoutEffect(() => {
    if (!item && !rooms && !error) return
    const active = document.activeElement
    if (active?.closest('.party') && !active.closest('[data-row=manage]')) return
    focusControl(document.querySelector<HTMLButtonElement>('.party button'))
  }, [rooms, error, item])
  return <main class={contrast ? 'browse party contrast' : 'browse party'}>
    <h1>{together()}</h1>
    {item && <div data-row="create"><button onClick={() => { enter(api.create(item)) }}><Icon name="add" /> {l.create}</button></div>}
    {matches?.map(room => <div data-row="join" key={room.id}>
      <button onClick={() => { enter(api.join(room.id)) }}>
        <strong>{l.join}</strong>
        <span><bdi>{room.item_title}</bdi><small><bdi>{room.created_by_name}</bdi></small></span>
        <em>{room.state === 'live' ? l.live : l.lobby}</em>
        <Icon name="profile" /> {room.seat_count}
      </button>
    </div>)}
    {error ? <p role="alert">{s.failed}</p> : !matches ? <p>{s.loading}</p> : !matches.length && <p>{l.empty}</p>}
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
  const [failed, fail] = useState(false)
  const ready = room.seats.find(seat => seat.user_id === viewer)?.ready
  const group = readiness(room, viewer)
  const l = labels()
  useLayoutEffect(() => {
    if (!document.activeElement?.closest('.party')) document.querySelector<HTMLButtonElement>('main button')?.focus()
  }, [group.canStart, offline])
  async function change(start: boolean) {
    if (busy || offline) return
    wait(true)
    fail(false)
    try {
      const next = await (start ? api.start(room.id) : api.ready(room.id, !ready))
      set(next)
    } catch { fail(true) } finally { wait(false) }
  }
  return <main class={contrast ? 'browse party contrast' : 'browse party'}>
    <span class="eyebrow">{l.lobby}</span>
    <h1 dir="auto">{room.item_title}</h1>
    <div data-row="manage">
      <button aria-disabled={offline || busy} onClick={() => { void change(false) }}>{ready ? l.waiting : l.ready}</button>
      <button disabled={!group.canStart || offline} onClick={() => { void change(true) }}>{l.start}</button>
      <button onClick={close}>{l.leave}</button>
    </div>
    {busy && <p role="status">{s.working}</p>}
    <p role="status">{l.ready} · {group.count}/{group.total}{group.alone && ` · ${l.minimum}`}</p>
    {offline && <p role="status">{l.reconnect}</p>}
    {failed && <p role="alert">{s.updateFailed}</p>}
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

function Seat(props: Member) {
  const { room, set, offline } = useRoom(props.api, props.initial, props.viewer)
  useLayoutEffect(() => {
    if (!room) document.querySelector<HTMLButtonElement>('main button')?.focus()
  }, [room])
  if (!room) return <main class="browse"><p role="alert">{labels().ended}</p>
    <div data-row="exit"><button onClick={props.close}>{s.back}</button></div>
  </main>
  if (room.transport) return <Live {...props} room={room} timeline={room.transport} offline={offline} />
  return <Lobby {...props} room={room} set={set} offline={offline} />
}

export function Party(props: Props) {
  const api = useMemo(() => parties(props.media.client), [props.media])
  const [room, join] = useState<Room>()
  const [pending, wait] = useState(false)
  const [failed, fail] = useState(false)
  const active = useRef(true)
  const seat = useRef<string>()
  function leave(id: string) { void api.leave(id).catch(() => undefined) }
  useLayoutEffect(() => () => {
    active.current = false
    if (seat.current) leave(seat.current)
  }, [api])
  function enter(request: Promise<Room>) {
    wait(true)
    fail(false)
    void request.then(result => {
      if (!active.current) {
        leave(result.id)
        return
      }
      seat.current = result.id
      join(result)
    }, () => { wait(false); fail(true) })
  }
  if (room) return <Seat {...props} api={api} initial={room} />
  if (pending) return <main class="browse"><p role="status">{s.working}</p>
    <div data-row="exit"><button onClick={props.close}>{s.back}</button></div></main>
  return <>
    {failed && <p role="alert">{s.failed}</p>}
    <Directory {...props} api={api} enter={enter} />
  </>
}
