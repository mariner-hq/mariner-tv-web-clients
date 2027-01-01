import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { parties, type Parties, type Room } from '../api/party.ts'
import type { SharedMedia } from '../api/playback.ts'
import { strings as s } from '../strings.ts'
import type { Card } from '../browse/cards.ts'
import { Lobby } from './Lobby.tsx'
import { labels } from './labels.ts'
import { Directory } from './Directory.tsx'
import { useRoom } from './events.ts'
import { Live } from './Live.tsx'
import type { Sources } from './Picker.tsx'
import { feedback } from './feedback.ts'

interface Props extends Sources {
  media: SharedMedia
  leaving: (request: Promise<Response>) => void
  viewer: string
  item: Card | undefined
  close: () => void
  contrast: boolean
}
interface Member extends Props { api: Parties; initial: Room; lostSeat: () => void }

function Unavailable({ close, message }: { close: () => void; message: string }) {
  useLayoutEffect(() => {
    document.querySelector<HTMLButtonElement>('main button')?.focus()
  }, [])
  return <main class="browse"><p role="alert">{message}</p>
    <div data-row="exit"><button onClick={close}>{s.back}</button></div>
  </main>
}

function Seat(props: Member) {
  const { room, set, offline, connecting, unavailable } = useRoom(props.api, props.initial, props.viewer, props.lostSeat)
  if (!room) return <Unavailable close={props.close} message={labels().ended} />
  if (unavailable || (room.state === 'live' && !room.transport?.session)) {
    return <Unavailable close={props.close} message={s.streamFailed} />
  }
  if (room.transport) return <Live {...props} room={room} timeline={room.transport} offline={offline} />
  return <Lobby {...props} room={room} set={set} offline={offline} connecting={connecting} />
}

export function Party(props: Props) {
  const api = useMemo(() => parties(props.media.client), [props.media])
  const [room, join] = useState<Room>()
  const [pending, wait] = useState(false)
  const [failed, fail] = useState('')
  const joining = useRef<ReturnType<Parties['join']>>()
  const seat = useRef<string>()
  function leave(id: string) { props.leaving(api.leave(id)) }
  useLayoutEffect(() => () => {
    joining.current = undefined
    if (seat.current) leave(seat.current)
  }, [api])
  function cancel() {
    joining.current = undefined
    wait(false)
    fail('')
  }
  function enter(request: ReturnType<Parties['join']>) {
    joining.current = request
    wait(true)
    fail('')
    void request.then(({ room, owned }) => {
      if (joining.current !== request) {
        if (owned) leave(room.id)
        return
      }
      // Leaving a reused seat would remove the PC too. Close only our stream.
      seat.current = owned ? room.id : undefined
      join(room)
    }, (error: unknown) => {
      if (joining.current !== request) return
      wait(false)
      fail(feedback(error, 'enter'))
    })
  }
  // Leave targets the viewer, so it could remove a newer seat after eviction.
  if (room) return <Seat {...props} api={api} initial={room} lostSeat={() => { seat.current = undefined }} />
  return <Directory {...props} api={api} enter={enter} cancel={cancel} busy={pending} message={failed} />
}
