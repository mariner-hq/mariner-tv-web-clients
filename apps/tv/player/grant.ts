import type { Grant } from '../api/grants.ts'
import { RequestError } from '../api/transport.ts'

export interface Recovery {
  replace: (target: number) => void
  denied: () => void
  expired: (target: number) => void
}

// Only the authenticated mint can establish whether a 401 on a grant
// means an expired playback credential or an expired viewer session.
export function lifetime(output: Recovery, target: () => number) {
  let grant: Grant | undefined
  let timer: number
  let deadline: number
  let active = true
  let checking = false
  function finish(status: number) {
    if (!active) return
    active = false
    if (status === 401) output.expired(target())
    else if ([200, 206, 416, 422, 503].includes(status)) output.replace(target())
    else output.denied()
  }
  const denied = () => { finish(403) }
  function fallback(anchor: number) {
    if (!active || checking) return
    checking = true
    if (!grant) { finish(422); return }
    void grant.probe(anchor).then(response => { finish(response.status) }, denied)
  }
  function begin(value: Grant) {
    grant = value
    const renew = () => {
      void value.renew().then(schedule, (error: unknown) => {
        if (!active) return
        if (error instanceof RequestError && [401, 403, 404, 422].includes(error.status)) finish(error.status)
        else timer = window.setTimeout(renew, 10000)
      })
    }
    function schedule({ renew_after_seconds: delay, expires_in_seconds: ttl }: Awaited<ReturnType<Grant['renew']>>) {
      if (!active) return
      if (delay < 60 || delay > 1800 || ttl <= delay) { denied(); return }
      window.clearTimeout(deadline)
      deadline = window.setTimeout(() => { finish(401) }, ttl * 1000)
      timer = window.setTimeout(renew, delay * 1000)
    }
    schedule(value.timing)
  }
  function stop() {
    active = false
    window.clearTimeout(timer)
    window.clearTimeout(deadline)
    void grant?.revoke()
  }
  return { fallback, denied, finish, active: () => active, begin, stop }
}
