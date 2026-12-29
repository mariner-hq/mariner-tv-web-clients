import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { parties, type Parties, type Room } from '../api/party.ts'
import type { Playback } from '../api/playback.ts'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'
import { social } from './social.ts'
import { Icon } from '../Icon.tsx'
import { Directory } from './Directory.tsx'
import { useRoom } from './events.ts'
import { Live } from './Live.tsx'
import type { Sources } from './Picker.tsx'
import { feedback } from './feedback.ts'

interface Props extends Sources {
  media: Playback
  viewer: string
  item: string | undefined
  close: () => void
  contrast: boolean
}
interface Member extends Props { api: Parties; initial: Room }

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
  const joining = useRef<Promise<Room>>()
  const seat = useRef<string>()
  function leave(id: string) { void api.leave(id).catch(() => undefined) }
  useLayoutEffect(() => () => {
    joining.current = undefined
    if (seat.current) leave(seat.current)
  }, [api])
  function cancel() {
    joining.current = undefined
    wait(false)
    fail('')
  }
  function enter(request: Promise<Room>) {
    joining.current = request
    wait(true)
    fail('')
    void request.then(result => {
      if (joining.current !== request) {
        leave(result.id)
        return
      }
      seat.current = result.id
      join(result)
    }, (error: unknown) => {
      if (joining.current !== request) return
      wait(false)
      fail(feedback(error))
    })
  }
  if (room) return <Seat {...props} api={api} initial={room} />
  return <Directory {...props} api={api} enter={enter} cancel={cancel} busy={pending} message={failed} />
}
