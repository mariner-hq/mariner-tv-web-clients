import { useLayoutEffect, useState } from 'preact/hooks'
import { remoteCode } from '../remote.ts'
import { Icon } from '../Icon.tsx'
import { strings as s } from '../strings.ts'
import type { Selection } from './session.ts'
import type { FinishTarget } from '../api/preferences.ts'
import { labels } from './strings.ts'

interface Props {
  title: string
  following: Selection | undefined
  delay: number | undefined
  next: (selection: Selection) => void
  restart: () => void
  close: () => void
  finish: (target: FinishTarget) => void
  target: FinishTarget
}

export function Finish({ title, following, delay, next, restart, close, finish, target }: Props) {
  // Only settings already confirmed when playback ended can start a countdown.
  const [seconds, setSeconds] = useState(following && !document.hidden ? delay : undefined)
  const counting = seconds !== undefined
  const cancel = () => { setSeconds(undefined) }
  useLayoutEffect(() => {
    if (!counting && !document.hidden && target !== 'stay') finish(target)
  }, [])
  useLayoutEffect(() => {
    document.querySelector<HTMLButtonElement>('.finish button')?.focus()
  }, [counting])
  useLayoutEffect(() => {
    if (!following || seconds === undefined) return
    const key = (event: KeyboardEvent) => {
      if (![27, 461, 10009, 19, 10252, 32].includes(remoteCode(event))) return
      event.preventDefault()
      event.stopImmediatePropagation()
      cancel()
    }
    const timer = window.setTimeout(() => {
      if (document.hidden) cancel()
      else if (seconds <= 1) next(following)
      else setSeconds(seconds - 1)
    }, seconds ? 1000 : 0)
    document.addEventListener('keydown', key, true)
    document.addEventListener('visibilitychange', cancel)
    window.addEventListener('pagehide', cancel)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', key, true)
      document.removeEventListener('visibilitychange', cancel)
      window.removeEventListener('pagehide', cancel)
    }
  }, [following, seconds, next])
  return <div class="finish">
    <p><Icon name="check" />{s.finished}{counting && ` · ${labels.starts} ${String(seconds)} s`}</p>
    <h1>{following && <span>{s.next}: </span>}<bdi>{following?.title ?? title}</bdi></h1>
    {counting && <progress aria-label={labels.starts} max={Math.max(1, Number(delay))} value={seconds} />}
    <div data-row="controls">
      {counting && <button onClick={cancel}><Icon name="close" />{labels.cancel}</button>}
      {following && <button onClick={() => { next(following) }}><Icon name="next" />{s.nextEpisode}</button>}
      <button onClick={restart}><Icon name="restart" />{s.restart}</button>
      <button onClick={close}><Icon name="stop" />{s.stop}</button>
    </div>
  </div>
}
