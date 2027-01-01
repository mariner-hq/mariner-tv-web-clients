import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'

type Action = () => Promise<void>

export function HistoryActions({ reset, mark, watched }: { reset?: Action | undefined; mark?: Action | undefined; watched: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [observed, choose] = useState<{ label: string; submit: Action }>()
  useLayoutEffect(() => { if (observed) dialog.current?.showModal() }, [observed])
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  function close() {
    dialog.current?.close()
    choose(undefined)
    fail(false)
  }
  async function confirm() {
    if (busy || !observed) return
    wait(true)
    try {
      await observed.submit()
      close()
      document.querySelector<HTMLButtonElement>('[data-key=play]')?.focus()
    } catch {
      fail(true)
    } finally { wait(false) }
  }
  if (!reset && !mark && !observed) return null
  const label = watched ? s.unwatch : s.clearProgress
  return <>
    <div data-row="progress">
      {reset && <button data-key="clear" onClick={() => { choose({ label, submit: reset }) }}>{label}</button>}
      {mark && <button data-key="mark" onClick={() => { choose({ label: s.mark, submit: mark }) }}>{s.mark}</button>}
    </div>
    {observed && <dialog class="synopsis" aria-label={observed.label} ref={dialog} onKeyDown={event => {
      if ([27, 461, 10009].includes(remoteCode(event))) {
        event.preventDefault()
        if (!busy) close()
      }
    }}>
      <h2>{observed.label}?</h2>
      {failed && <p role="alert">{s.changeFailed}</p>}
      <div data-row="confirm">
        <button onClick={() => { if (!busy) close() }}>{s.cancel}</button>
        <button onClick={() => { void confirm() }}>{busy ? s.working : observed.label}</button>
      </div>
    </dialog>}
  </>
}
