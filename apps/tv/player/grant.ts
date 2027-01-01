import type { NativeSource } from '../api/playback.ts'

// Keep the URL stable across renewal, even on pause. A delayed response
// after Back must neither arm a timer nor leave a live grant behind.
export function release(source: NativeSource) {
  void source.revoke().catch(() => undefined)
}

function maintain(source: NativeSource, failed: () => void) {
  let active = true
  let timer: number
  function schedule(seconds: number) {
    if (!active) return
    if (!(seconds >= 60 && seconds <= 1800)) { failed(); return }
    timer = window.setTimeout(() => {
      void source.renew().then(schedule, () => { if (active) failed() })
    }, seconds * 1000)
  }
  schedule(source.renewAfter)
  return () => {
    active = false
    window.clearTimeout(timer)
    release(source)
  }
}

export interface Recovery {
  replace: (target: number) => void
  denied: () => void
  expired: (target: number) => void
}

export function lifetime(output: Recovery, target: () => number) {
  let source: NativeSource | undefined
  let stop: (() => void) | undefined
  let active = true
  let checking = false
  function denied() {
    if (active) output.denied()
    active = false
  }
  function fallback() {
    if (!active || checking) return
    checking = true
    if (!source) { active = false; output.replace(target()); return }
    // Native media errors hide the HTTP status. Require an authenticated
    // verdict before choosing a replacement transport.
    void source.failure().then(reason => {
      if (!active) return
      active = false
      if (reason === 'delivery') output.replace(target())
      else if (reason === 'expired') output.expired(target())
      else output.denied()
    }, denied)
  }
  function begin(value: NativeSource) {
    source = value
    stop = maintain(value, fallback)
  }
  return { fallback, denied, active: () => active, begin, stop() { active = false; stop?.() } }
}
