import { useRef, useState } from 'preact/hooks'
import { remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'

const names: Record<string, string> = {
  es: 'Borrar progreso', fr: 'Effacer la progression', de: 'Fortschritt löschen',
  ar: 'مسح تقدم المشاهدة', pt: 'Limpar progresso',
}

export function ClearProgress({ reset }: { reset: () => Promise<void> }) {
  const label = names[document.documentElement.lang] ?? 'Clear viewing progress'
  const dialog = useRef<HTMLDialogElement>(null)
  const observed = useRef(reset)
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  function close() {
    if (!busy) dialog.current?.close()
  }
  async function confirm() {
    if (busy) return
    wait(true)
    try {
      await observed.current()
      dialog.current?.close()
      document.querySelector<HTMLButtonElement>('[data-key=play]')?.focus()
    } catch {
      fail(true)
      wait(false)
    }
  }
  return <>
    <div data-row="progress">
      <button data-key="clear" onClick={() => {
        observed.current = reset
        fail(false)
        dialog.current?.showModal()
      }}>{label}</button>
    </div>
    <dialog class="synopsis" aria-label={label} ref={dialog} onKeyDown={event => {
      if ([27, 461, 10009].includes(remoteCode(event))) {
        event.preventDefault()
        close()
      }
    }}>
      <h2>{label}?</h2>
      {failed && <p role="alert">{s.changeFailed}</p>}
      <div data-row="confirm">
        <button onClick={close}>{s.cancel}</button>
        <button onClick={() => { void confirm() }}>{busy ? s.working : label}</button>
      </div>
    </dialog>
  </>
}
