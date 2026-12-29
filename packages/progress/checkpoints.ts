import { clampSeek } from '../playback/index.ts'

export function checkpoints(anchor: number, duration: number, write: (at: number) => Promise<void>, warn: (failed: boolean) => void) {
  let saved = anchor
  let attempted = anchor
  let pending: { at: number } | undefined
  return (position: number, periodic = false) => {
    const at = clampSeek(position, duration)
    if (!duration || at === (pending?.at ?? saved) || (periodic && Math.abs(at - attempted) < 10)) return
    const attempt = { at }
    pending = attempt
    attempted = at
    const settle = (failed: boolean) => {
      if (!failed) saved = at
      if (pending === attempt) pending = undefined
      warn(failed)
    }
    void write(at).then(() => { settle(false) }, () => { settle(true) })
  }
}
