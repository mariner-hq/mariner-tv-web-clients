import * as v from 'valibot'
import * as endpoints from './operations.ts'
import { authentication, logout, type Session } from './session.ts'
import { RequestError, transport } from './transport.ts'

const challenge = v.object({
  user_code: v.pipe(v.string(), v.regex(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/)),
  device_code: v.string(), verification_uri: v.pipe(v.string(), v.regex(/^\/connect$/)),
  expires_in: v.number(), interval: v.number(),
})

export interface DisplayCode { code: string; url: string; until: number }
interface Events {
  display: (value: DisplayCode) => void
  failed: (error: unknown) => void
  connected: (session: Session) => void
}

async function exchange(client: ReturnType<typeof transport>, origin: string, device_code: string) {
  const result = await client.request(endpoints.devicePoll, { body: { device_code } })
  if (result.status === 202) return undefined
  if (result.status !== 200) throw new RequestError(502)
  return authentication(origin, result)
}

export function pair(origin: string, events: Events) {
  const client = transport(origin)
  let active = true
  let timer: number | undefined
  let expiry: number | undefined
  function stop() {
    active = false
    window.clearTimeout(timer)
    window.clearTimeout(expiry)
  }
  function fail(error: unknown) {
    if (active) events.failed(error)
    stop()
  }
  async function start() {
    const data = await client.read(challenge, endpoints.deviceStart)
    if (!active) return
    const lifetime = Math.min(300, data.expires_in) * 1000
    const until = Date.now() + lifetime
    let delay = Math.max(1, data.interval) * 1000
    const expire = () => { fail(new RequestError(400)) }
    expiry = window.setTimeout(expire, lifetime)
    events.display({ code: data.user_code, url: origin + data.verification_uri, until })
    async function poll() {
      if (Date.now() >= until) {
        expire()
        return
      }
      try {
        const session = await exchange(client, origin, data.device_code)
        if (session) {
          if (!active || Date.now() >= until) return void logout(session).catch(() => undefined)
          stop()
          events.connected(session)
          return
        }
      } catch (error) {
        if (!(error instanceof RequestError && error.status === 429)) {
          fail(error)
          return
        }
        delay += 5000
      }
      if (active) timer = window.setTimeout(() => { void poll() }, delay)
    }
    timer = window.setTimeout(() => { void poll() }, delay)
  }
  void start().catch(fail)
  return stop
}
