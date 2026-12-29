import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'
import type { ComponentChildren } from 'preact'

export function Synopsis({ title, text, label, children }: {
  title: string; text?: string; label?: string; children?: ComponentChildren
}) {
  const [open, show] = useState(false)
  const popup = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    popup.current?.close()
    show(false)
    trigger.current?.focus()
  }
  useLayoutEffect(() => {
    if (!open) return
    popup.current?.showModal()
    const handle = (event: KeyboardEvent) => {
      const paragraph = body.current
      if (!popup.current?.open || !paragraph) return
      const code = remoteCode(event)
      if (![27, 38, 40, 461, 10009].includes(code)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (code === 38 || code === 40) paragraph.scrollTop += paragraph.clientHeight * (code === 38 ? -.8 : .8)
      else close()
    }
    document.addEventListener('keydown', handle, true)
    return () => { document.removeEventListener('keydown', handle, true) }
  }, [open])
  return <>
    <button ref={trigger} data-key={label ? 'info' : 'expand'} aria-haspopup="dialog" onClick={() => { show(true) }}>{label ?? s.more}</button>
    {open && <dialog class="synopsis" ref={popup} aria-label={title} onCancel={close}>
      <h2>{title}</h2>
      {text ? <p class="synopsis-body" ref={body} dir="auto">{text}</p>
        : <div class="synopsis-body" ref={body} dir="auto">{children}</div>}
      <button onClick={close}>{s.back}</button>
    </dialog>}
  </>
}
