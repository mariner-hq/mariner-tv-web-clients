import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'

interface Props {
  title: string
  label: string
  pin: (open: boolean) => void
  captions?: boolean
  children: (dismiss: () => void) => ComponentChildren
}

function keepVisible(button: EventTarget | null) {
  if (!(button instanceof HTMLButtonElement)) return
  const list = button.closest<HTMLElement>('.choices')
  if (!list) return
  const top = button.offsetTop - button.offsetHeight / 3
  const bottom = top + button.offsetHeight * 5 / 3
  if (top < list.scrollTop) list.scrollTop = top
  else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
}

export function Drawer({ title, label, pin, captions, children }: Props) {
  const [open, show] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const dismiss = () => {
    dialog.current?.close()
    show(false)
    trigger.current?.focus()
  }
  useLayoutEffect(() => {
    if (!open) return
    dialog.current?.showModal()
    pin(true)
    dialog.current?.querySelector<HTMLButtonElement>('[data-row=choice] [aria-pressed=true]')?.focus()
    const back = (event: KeyboardEvent) => {
      if (![27, 461, 10009].includes(remoteCode(event))) return
      event.preventDefault()
      event.stopImmediatePropagation()
      dismiss()
    }
    document.addEventListener('keydown', back, true)
    return () => {
      document.removeEventListener('keydown', back, true)
      pin(false)
    }
  }, [open, pin])
  return <>
    <button ref={trigger} aria-haspopup="dialog" aria-expanded={open} onClick={() => { show(true) }}>{label}</button>
    {open && <dialog ref={dialog} class={captions ? 'picker captions' : 'picker'} aria-label={title}
      onCancel={dismiss} onFocusIn={event => { keepVisible(event.target) }}>
      <div class="choices">
        <h2>{title}</h2>
        {children(dismiss)}
        <div data-row="dismiss"><button onClick={dismiss}>{s.back}</button></div>
      </div>
    </dialog>}
  </>
}
