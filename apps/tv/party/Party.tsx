import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { parties, type Parties, type Room } from '../api/party.ts'
import type { Playback } from '../api/playback.ts'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'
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
    document.querySelector<HTMLButtonElement>('main button')?.focus()
  }, [rooms, error, item])
  return <main class={contrast ? 'browse party contrast' : 'browse party'}>
    <h1>{together()}</h1>
    {item && <div data-row="create"><button onClick={() => { enter(api.create(item)) }}>{l.create}</button></div>}
    {matches?.map(room => <div data-row="join" key={room.id}>
      <button onClick={() => { enter(api.join(room.id)) }}>
        {l.join} · {room.item_title} · {room.created_by_name} · {room.state === 'live' ? l.live : l.lobby} ({room.seat_count})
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
  return { alone: present.length < 2, ready: present.every(seat => seat.ready) }
}

function Lobby({ room, api, viewer, close, contrast, set, offline }: Member & {
  room: Room; set: (room: Room) => void; offline: boolean
}) {
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  const ready = room.seats.find(seat => seat.user_id === viewer)?.ready
  const group = readiness(room, viewer)
  const l = labels()
  useLayoutEffect(() => { document.querySelector<HTMLButtonElement>('main button')?.focus() }, [])
  async function change(start: boolean) {
    if (busy) return
    wait(true)
    fail(false)
    try {
      const next = await (start ? api.start(room.id) : api.ready(room.id, !ready))
      set(next)
    } catch { fail(true) } finally { wait(false) }
  }
  return <main class={contrast ? 'browse party contrast' : 'browse party'}>
    <span class="eyebrow">{l.lobby}</span>
    <h1>{room.item_title}</h1>
    <div data-row="manage">
      <button aria-pressed={!!ready} onClick={() => { void change(false) }}>{ready ? l.waiting : l.ready}</button>
      <button disabled={group.alone || !group.ready || offline} onClick={() => { void change(true) }}>{l.start}</button>
      <button onClick={close}>{l.leave}</button>
    </div>
    {busy && <p role="status">{s.working}</p>}
    {group.alone && <p>{l.minimum}</p>}
    {offline && <p role="status">{l.reconnect}</p>}
    {failed && <p role="alert">{s.updateFailed}</p>}
    {room.seats.map(seat => <p key={seat.user_id} class="seat" data-online={String(seat.connected)}>
      {seat.display_name} · {seat.ready ? l.ready : l.waiting}
    </p>)}
  </main>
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
