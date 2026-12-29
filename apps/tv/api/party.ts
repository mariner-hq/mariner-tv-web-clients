import { array, boolean, nullish, number, object, parse, pipe, regex, string, type InferOutput } from 'valibot'
import { endpoints as api } from './endpoints.ts'
import type { transport } from './transport.ts'

const state = pipe(string(), regex(/^(lobby|live)$/))
const identity = { id: string(), item_id: string(), item_title: string(), state }
const summaries = array(object({ ...identity, created_by_name: string(), seat_count: number() }))
const seats = array(object({ user_id: string(), display_name: string(), ready: boolean(), connected: boolean() }))
const message = object({ id: number(), display_name: string(), body: string(), kind: nullish(string()) })
const timeline = object({
  playing: boolean(), position_seconds: number(),
  paused_by: nullish(object({ display_name: string() })),
  session: nullish(object({
    session_id: pipe(string(), regex(/^[\w-]+$/)), session_start_seconds: number(),
  })),
})
const detail = object({
  ...identity, seats, duration_seconds: number(), transport: nullish(timeline), recent_chat: array(message),
})
export type Room = InferOutput<typeof detail>
export type Timeline = InferOutput<typeof timeline>
export type Control = { action: 'play' | 'pause' } | { action: 'seek'; position: number }
export type Parties = ReturnType<typeof parties>

export function parties({ read, request }: ReturnType<typeof transport>) {
  return {
    list: () => read(summaries, api.parties),
    create: (item_id: string) => read(detail, api.createParty, { body: { item_id } }),
    join: (id: string) => read(detail, api.joinParty, { id }),
    get: (id: string) => read(detail, api.party, { id }),
    ready: (id: string, ready: boolean) => read(detail, api.readyParty, { id, body: { ready } }),
    start: (id: string) => read(detail, api.startParty, { id }),
    leave: (id: string) => request(api.leaveParty, { id }),
    control: (id: string, body: Control) => request(api.controlParty, { id, body }),
    chat: (id: string, body: string, kind: 'text' | 'reaction' = 'text') => request(api.chatParty, { id, body: { kind, body } }),
    events: (id: string) => request(api.partyEvents, { id }),
  }
}

export function roomUpdate(data: string): (room: Room) => Room | undefined {
  const payload: unknown = JSON.parse(data)
  switch (parse(object({ event: string() }), payload).event) {
    case 'party.ended': return () => undefined
    case 'party.updated': {
      const update = parse(object({ state, seats, transport: nullish(timeline) }), payload)
      return room => ({ ...room, ...update })
    }
    case 'party.live':
    case 'party.transport': {
      const update = parse(object({ transport: timeline }), payload)
      return room => ({ ...room, state: 'live', ...update })
    }
    case 'party.chat': {
      const entry = parse(object({ message }), payload).message
      return room => room.recent_chat.some(row => row.id === entry.id) ? room
        : { ...room, recent_chat: [...room.recent_chat.slice(-49), entry] }
    }
    default: return room => room
  }
}
