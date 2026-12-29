import { useLayoutEffect, useState } from 'preact/hooks'
import { focusControl, platformBack } from './remote.ts'
import { strings as s } from './strings.ts'

export function ExitPrompt() {
  const [previous, show] = useState<HTMLElement>()
  useLayoutEffect(() => {
    const open = () => { show(document.activeElement instanceof HTMLElement ? document.activeElement : document.body) }
    window.addEventListener('mariner-exit', open)
    return () => { window.removeEventListener('mariner-exit', open) }
  }, [])
  useLayoutEffect(() => {
    if (previous) focusControl(document.querySelector<HTMLElement>('#cancel-exit'))
  }, [previous])
  if (!previous) return null
  function cancel() {
    show(undefined)
    focusControl(previous)
  }
  return <div class="exit-prompt" role="dialog" aria-modal="true" aria-labelledby="exit-title">
    <section>
      <img src="logo.svg" alt="" />
      <h2 id="exit-title">{s.exitPrompt}</h2>
      <div data-row="exit">
        <button id="cancel-exit" onClick={cancel}>{s.cancel}</button>
        <button onClick={() => { cancel(); platformBack(window) }}>{s.exit}</button>
      </div>
    </section>
  </div>
}
