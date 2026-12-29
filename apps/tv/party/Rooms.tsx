import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { focusControl } from '../remote.ts'
import type { Parties } from '../api/party.ts'
import { Artwork } from '../Artwork.tsx'
import { Icon } from '../Icon.tsx'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'
import { Portrait } from './Portrait.tsx'
import { copy } from './copy.ts'

type Summary = Awaited<ReturnType<Parties['list']>>[number]
interface Props { rooms: Summary[]; join: (id: string) => void; disabled: boolean }

function RoomCard({ room, join, disabled }: Omit<Props, 'rooms'> & { room: Summary }) {
  const l = labels()
  const state = room.state === 'live' ? l.live : l.lobby
  return <button class="room-card" data-room={room.id} disabled={disabled} onClick={() => { join(room.id) }}
    aria-label={`${l.join} ${room.item_title} · ${room.created_by_name} · ${state} · ${String(room.seat_count)}`}>
    <Artwork class="room-cover" art={{ poster: room.poster_url }} />
    <span class="room-copy">
      <span class="room-meta">
        <em data-state={room.state}>{state}</em>
        <Icon name="party" />{room.seat_count}
      </span>
      <bdi class="room-name">{room.item_title}</bdi>
      <span class="room-host">
        <Portrait name={room.created_by_name} avatar={room.created_by_avatar_key} />
        <bdi>{room.created_by_name}</bdi>
      </span>
    </span>
    <strong>{l.join}<Icon name="chevronRight" /></strong>
  </button>
}

export function Rooms({ rooms, join, disabled }: Props) {
  const [limit, expand] = useState(8)
  const selected = useRef<string>()
  const next = useRef<number>()
  useLayoutEffect(() => {
    if (disabled) return
    const cards = Array.from(document.querySelectorAll<HTMLButtonElement>('.room-card'))
    if (next.current !== undefined) {
      focusControl(cards[next.current])
      next.current = undefined
    } else if (document.activeElement === document.body && selected.current) {
      focusControl(cards.find(card => card.dataset.room === selected.current))
    }
  }, [rooms, limit, disabled])
  const rows = []
  for (let i = 0; i < Math.min(limit, rooms.length); i += 2) {
    rows.push(<div data-row="join" key={i}>
      {rooms.slice(i, i + 2).map(room => <RoomCard key={room.id} room={room} join={join} disabled={disabled} />)}
    </div>)
  }
  return <section class="party-rooms" onFocusIn={event => {
    if (event.target instanceof HTMLElement) selected.current = event.target.dataset.room
  }}>
    <h2>{copy().rooms} <small>{rooms.length}</small></h2>
    {rows}
    {rooms.length > limit && <div data-row="more"><button onClick={() => {
      next.current = limit
      expand(limit + 8)
    }}>{s.more}</button></div>}
  </section>
}
