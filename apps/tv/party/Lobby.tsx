import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Room, Parties } from '../api/party.ts'
import { Artwork } from '../Artwork.tsx'
import { Icon } from '../Icon.tsx'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'
import { social } from './social.ts'
import { copy } from './copy.ts'
import { feedback } from './feedback.ts'
import { Portrait } from './Portrait.tsx'
import { together } from '../together.ts'
import { clock } from '../../../packages/playback/index.ts'
import { remoteCode } from '../remote.ts'

interface Props {
  room: Room; api: Parties; viewer: string; close: () => void
  contrast: boolean; set: (room: Room) => void; offline: boolean; connecting: boolean
}

function presentOnTV(seat: Room['seats'][number], { viewer, offline }: Props) {
  return seat.user_id === viewer ? !offline : seat.connected
}

function readiness(props: Props) {
  const present = props.room.seats.filter(seat => presentOnTV(seat, props))
  const count = present.filter(seat => seat.ready).length
  const ready = present.find(seat => seat.user_id === props.viewer)?.ready
  const canStart = !!ready && present.length >= 2 && count === present.length
  const text = copy()
  const hint = canStart ? text.go : present.length < 2 ? text.minimum : !ready ? text.check : text.wait
  return { canStart, ready, count, total: present.length, hint }
}

function Feature({ room }: Pick<Props, 'room'>) {
  const creator = room.created_by
  return <section class="lobby-feature">
    <Artwork class="room-cover" art={{ poster: room.poster_url }} />
    <div>
      <span class="room-tag">{labels().lobby}</span>
      <h1 dir="auto">{room.item_title}</h1>
      {room.duration_seconds > 0 && <small dir="ltr">{clock(room.duration_seconds)}</small>}
      {creator && <div class="room-host">
        <Portrait name={creator.display_name} avatar={creator.avatar_key} />
        {copy().host} · <bdi>{creator.display_name}</bdi>
      </div>}
    </div>
  </section>
}

function seatStatus(seat: Room['seats'][number], props: Props) {
  if (!presentOnTV(seat, props)) return seat.user_id === props.viewer ? copy().connecting : social().away
  return seat.ready ? labels().ready : labels().waiting
}

function Seats(props: Props) {
  const { room, viewer } = props
  const [offset, move] = useState(0)
  const seats = room.seats
  const size = 4
  const first = offset < seats.length ? offset : 0
  return <section class="seats" aria-label={copy().here}>
    {seats.slice(first, first + size).map(seat => <div key={seat.user_id} class="seat" data-ready={seat.ready && presentOnTV(seat, props)}>
      <Portrait name={seat.display_name} avatar={seat.avatar_key} />
      <span class="seat-name"><bdi>{seat.display_name}</bdi> · {seatStatus(seat, props)}</span>
      {seat.user_id === viewer && <small>{social().you}</small>}
      <Icon name={seat.ready && presentOnTV(seat, props) ? 'check' : 'profile'} />
    </div>)}
    {seats.length > size && <div data-row="roster">
      <button onClick={() => { move(first + size < seats.length ? first + size : 0) }}>
        {first + 1}–{Math.min(first + size, seats.length)} / {seats.length} <Icon name="chevronRight" />
      </button>
    </div>}
  </section>
}

function Actions({ props, group }: { props: Props; group: ReturnType<typeof readiness> }) {
  const { room, api, close, set, offline } = props
  const [busy, wait] = useState(false)
  const [failed, fail] = useState('')
  const blocked = offline || busy
  const ready = useRef<HTMLButtonElement>(null)
  const play = useRef<HTMLButtonElement>(null)
  const advance = useRef(false)
  const l = labels()
  const primary = group.canStart && !blocked ? play : ready
  useLayoutEffect(() => {
    if (advance.current && !busy) {
      if (group.canStart && document.activeElement === ready.current) play.current?.focus()
      advance.current = false
    }
    if (!document.activeElement?.closest('.party')) primary.current?.focus()
  }, [group.canStart, primary, busy, room.seats.length])
  async function change(start: boolean) {
    if (blocked) return
    wait(true)
    fail('')
    try {
      const next = await (start ? api.start(room.id) : api.ready(room.id, !group.ready))
      advance.current = !start && !group.ready
      set(next)
    } catch (error) { fail(feedback(error, 'lobby')) } finally { wait(false) }
  }
  return <>
    <div data-row="manage" onKeyDown={event => {
      if (remoteCode(event) === 13 && event.repeat) event.preventDefault()
    }}>
      <button class={!group.ready ? 'party-primary' : ''} ref={ready} aria-disabled={blocked}
        onClick={() => { void change(false) }}><Icon name="check" />{group.ready ? l.waiting : l.ready}</button>
      <button class={group.canStart ? 'party-primary' : ''} ref={play} disabled={!group.canStart || blocked}
        onClick={() => { void change(true) }}><Icon name="play" />{l.start}</button>
      <button onClick={close}><Icon name="back" />{l.leave}</button>
    </div>
    {failed && <p role="alert">{failed}</p>}
    {busy && <p role="status">{s.working}</p>}
  </>
}

export function Lobby(props: Props) {
  const group = readiness(props)
  const l = labels()
  return <main class={`browse party lobby${props.contrast ? ' contrast' : ''}`}>
    <div class="party-brand"><Icon name="party" />{together()}</div>
    <div class="lobby-body">
      <Feature room={props.room} />
      <aside class="roster">
        <h2>{copy().here} <small role="status">{l.ready} · {group.count}/{group.total}</small></h2>
        <progress value={group.count} max={Math.max(group.total, 2)} aria-label={l.ready} />
        <Seats {...props} />
      </aside>
    </div>
    <p class="lobby-hint" aria-live="polite">
      {props.connecting ? copy().connecting : props.offline ? l.reconnect : group.hint}
    </p>
    <Actions props={props} group={group} />
  </main>
}
