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

function subscribe(api: Parties, id: string, viewer: string, current: { current: Room | undefined },
  set: (value: Room | undefined) => void, disconnect: (value: boolean) => void, unavailable: () => void) {
  let active = true
  const stopped = () => !active
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  let timer: number | undefined
  function accept(next?: Room) {
    if (!active) return
    if (!next?.seats.some(seat => seat.user_id === viewer)) {
      active = false
      void reader?.cancel().catch(() => undefined)
      set(undefined)
    } else set(next)
  }
  async function connect() {
    try {
      const response = await api.events(id)
      reader = stream(response)
      if (!active) return
      if (!reader) {
        active = false
        unavailable()
        return
      }
      // Subscribe first so changes during the snapshot are queued.
      const snapshot = await api.get(id)
      if (stopped()) return
      disconnect(false)
      accept(snapshot)
      await consume(reader, line => {
        if (current.current) accept(roomUpdate(line)(current.current))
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

export function useRoom(api: Parties, initial: Room, viewer: string) {
  const [room, render] = useState<Room | undefined>(initial)
  const current = useRef<Room | undefined>(initial)
  function set(value: Room | undefined) {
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
    if (latest === room || next.state === 'live') set(next)
    else if (latest.seats === room?.seats) set({ ...latest, seats: next.seats })
  }
  return { room, set: applyLobby, offline: offline !== false, connecting: offline === undefined, unavailable }
}
