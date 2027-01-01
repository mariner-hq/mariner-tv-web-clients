import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { roomUpdate, type Parties, type Room } from '../api/party.ts'
import { RequestError } from '../api/transport.ts'

function stream(response: Response) {
  const reader = response.body?.getReader()
  if (response.headers.get('Content-Type')?.startsWith('text/event-stream')) return reader
  void reader?.cancel().catch(() => undefined)
  return undefined
}

async function consume(reader: ReadableStreamDefaultReader<Uint8Array>, receive: (line: string) => void) {
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const timer = window.setTimeout(() => { void reader.cancel().catch(() => undefined) }, 45000)
    let chunk
    try { chunk = await reader.read() } finally { window.clearTimeout(timer) }
    if (chunk.done) return
    buffer += decoder.decode(chunk.value, { stream: true })
    if (buffer.length > 1024 * 1024) throw Error('Oversized party event')
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (line.startsWith('data:')) receive(line.slice(5))
    }
  }
}

type Change = ReturnType<typeof roomUpdate>['apply']

// Playing rooms broadcast once per second. A slow snapshot can overlap every
// heartbeat. Only accept agreement on the live session and play state; the
// next heartbeat will correct clock drift without guessing the order of seeks.
function agrees(room: Room, latest?: Change) {
  if (!latest) return true
  const clock = room.transport
  const update = latest(room)?.transport
  return room.state === 'live' && clock?.playing && update?.playing && clock.session &&
    clock.session.session_id === update.session?.session_id
}

async function follow(reader: ReadableStreamDefaultReader<Uint8Array>, snapshot: () => Promise<Room>,
  ready: (room: Room) => void, receive: (apply: Change) => void) {
  // Drain even while the snapshot is pending: queued bytes can hide a closed connection.
  let pending: Change[] | undefined = []
  let changes = 0
  let latest: Change | undefined
  let size = 0
  const end = consume(reader, line => {
    const update = roomUpdate(line)
    if (!pending) {
      receive(update.apply)
      return
    }
    size += line.length + 1
    if (size > 1024 * 1024) throw Error('Oversized party backlog')
    if (update.event === 'party.transport') latest = update.apply
    else if (update.refresh) changes++
    else pending.push(update.apply)
  })
  // Snapshots and transport events have no shared sequence. Confirm overlapping
  // changes with a fresh read, preserving chat by message ID. Reconnect on churn.
  for (let attempt = 0; attempt < 3; attempt++) {
    const before = changes
    latest = undefined
    const room = await Promise.race([end, snapshot()])
    if (!room) return
    if (changes !== before || !agrees(room, latest)) continue
    ready(room)
    for (const apply of pending) receive(apply)
    pending = undefined
    return end
  }
}

function subscribe(api: Parties, id: string, viewer: string, current: { current: Room | undefined },
  set: (value: Room | undefined) => void, disconnect: (value: boolean) => void, unavailable: () => void) {
  let active = true
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  let timer: number | undefined
  function accept(next?: Room) {
    if (!active) return
    const mine = next?.seats.find(seat => seat.user_id === viewer)
    if (!mine) {
      active = false
      void reader?.cancel().catch(() => undefined)
      set(undefined)
    } else if (!mine.connected) {
      // Older servers can apply a previous device's late disconnect to this
      // seat. Only a fresh stream handshake restores server-side presence.
      disconnect(true)
      void reader?.cancel().catch(() => undefined)
    } else set(next)
  }
  async function connect() {
    try {
      reader = stream(await api.events(id))
      if (!active) return
      if (!reader) {
        active = false
        unavailable()
        return
      }
      await follow(reader, () => api.get(id), snapshot => {
        if (!active) return
        disconnect(false)
        accept(snapshot)
      }, apply => {
        if (current.current) accept(apply(current.current))
      })
    } catch (error) {
      if (error instanceof RequestError && [403, 404, 410].includes(error.status)) accept()
    } finally {
      void reader?.cancel().catch(() => undefined)
      if (active) {
        disconnect(true)
        timer = window.setTimeout(() => { void connect() }, 2000)
      }
    }
  }
  void connect()
  return () => {
    active = false
    window.clearTimeout(timer)
    void reader?.cancel().catch(() => undefined)
  }
}

export function useRoom(api: Parties, initial: Room, viewer: string, lostSeat: () => void) {
  const [room, render] = useState<Room | undefined>(initial)
  const current = useRef<Room | undefined>(initial)
  function set(value: Room | undefined) {
    if (!value) lostSeat()
    current.current = value
    render(value)
  }
  const [offline, disconnect] = useState<boolean>()
  const [unavailable, block] = useState(false)
  useLayoutEffect(() => {
    let stop: (() => void) | undefined
    function suspend() {
      stop?.()
      stop = undefined
      disconnect(true)
    }
    function resume() {
      if (document.hidden) suspend()
      else if (!stop && current.current) stop = subscribe(api, initial.id, viewer, current, set, disconnect, () => { block(true) })
    }
    resume()
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pagehide', suspend)
    window.addEventListener('pageshow', resume)
    return () => {
      stop?.()
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pagehide', suspend)
      window.removeEventListener('pageshow', resume)
    }
  }, [api, initial, viewer])
  // The caller captured this render's room before sending Ready or Start.
  function applyLobby(next: Room) {
    const latest = current.current
    if (latest?.state !== 'lobby') return
    if (!next.seats.some(seat => seat.user_id === viewer)) return
    if (latest === room || next.state === 'live') set(next)
    else if (latest.seats === room?.seats) set({ ...latest, seats: next.seats })
  }
  return { room, set: applyLobby, offline: offline !== false, connecting: offline === undefined, unavailable }
}
