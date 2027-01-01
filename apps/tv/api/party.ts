import { array, boolean, nullish, number, object, parse, pipe, regex, string, type InferOutput } from 'valibot'
import { endpoints as api } from './endpoints.ts'
import { RequestError, type transport } from './transport.ts'

const state = pipe(string(), regex(/^(lobby|live)$/))
const identity = { id: string(), item_id: string(), item_title: string(), poster_url: nullish(string()), state }
const person = { display_name: string(), avatar_key: nullish(string()) }
const summaries = array(object({ ...identity, created_by_name: string(), created_by_avatar_key: nullish(string()), seat_count: number() }))
const seats = array(object({ ...person, user_id: string(), ready: boolean(), connected: boolean() }))
const message = object({ ...person, id: number(), user_id: nullish(string()), body: string(), kind: nullish(string()) })
const timeline = object({
  playing: boolean(), position_seconds: number(),
  paused_by: nullish(object({ display_name: string() })),
  session: nullish(object({
    session_id: pipe(string(), regex(/^[\w-]+$/)), session_start_seconds: number(),
    subtitle_track_id: nullish(string()),
  })),
})
const detail = object({
  ...identity, seats, created_by: nullish(object({ ...person, user_id: string() })),
  duration_seconds: number(), transport: nullish(timeline), recent_chat: array(message),
})
export type Room = InferOutput<typeof detail>
export type Timeline = InferOutput<typeof timeline>
export type Control = { action: 'play' | 'pause' } | { action: 'seek'; position: number }
  | { action: 'set_subtitle'; track_id: string | null }
export type Parties = ReturnType<typeof parties>

export function parties({ read, request }: ReturnType<typeof transport>) {
  const get = (id: string) => read(detail, api.party, { id })
  async function recover(id: string, error: unknown) {
    if (!(error instanceof RequestError && error.status === 409)) throw error
    return get(id)
  }
  return {
    list: () => read(summaries, api.parties),
    create: async (item_id: string) => ({ room: await read(detail, api.createParty, { body: { item_id } }), owned: true }),
    async join(id: string, viewer: string) {
      try { return { room: await read(detail, api.joinParty, { id }), owned: true } }
      catch (error) {
        // A conflict can also mean capacity. Only reconnect an existing seat.
        const room = await recover(id, error)
        if (!room.seats.some(seat => seat.user_id === viewer)) throw error
        return { room, owned: false }
      }
    },
    get,
    ready: (id: string, ready: boolean) => read(detail, api.readyParty, { id, body: { ready } }),
    async start(id: string) {
      try { return await read(detail, api.startParty, { id }) }
      catch (error) {
        const room = await recover(id, error)
        if (room.state !== 'live') throw error
        return room
      }
    },
    leave: (id: string) => request(api.leaveParty, { id }),
    control: (id: string, body: Control) => request(api.controlParty, { id, body }),
    chat: (id: string, body: string, kind: 'text' | 'reaction' = 'text') => request(api.chatParty, { id, body: { kind, body } }),
    events: (id: string) => request(api.partyEvents, { id }),
  }
}

export function roomUpdate(data: string) {
  const payload: unknown = JSON.parse(data)
  const { event } = parse(object({ event: string() }), payload)
  const refresh = ['party.updated', 'party.live', 'party.transport'].includes(event)
  return { event, refresh, apply: change(event, payload) }
}

function change(event: string, payload: unknown): (room: Room) => Room | undefined {
  switch (event) {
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
