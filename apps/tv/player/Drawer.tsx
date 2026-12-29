import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { remoteCode } from '../remote.ts'
import { Icon } from '../Icon.tsx'
import { strings as s } from '../strings.ts'

interface Props {
  title: string
  label: string
  pin: (open: boolean) => void
  icon: 'captions' | 'speed' | 'quality' | 'playlist'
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

export function Choice({ selected, action, children }: {
  selected: boolean; action: () => void; children: ComponentChildren
}) {
  return <button aria-pressed={selected} onClick={action}>{children}{selected && <Icon name="check" />}</button>
}

export function Drawer({ title, label, pin, icon, children }: Props) {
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
    <button ref={trigger} aria-haspopup="dialog" aria-expanded={open} onClick={() => { show(true) }}>
      <Icon name={icon} />{label}
    </button>
    {open && <dialog ref={dialog} class={`picker ${icon === 'playlist' ? 'chapters' : icon}`} aria-label={title}
      onCancel={dismiss} onFocusIn={event => { keepVisible(event.target) }}>
      <div class="choices">
        <h2><Icon name={icon} />{title}</h2>
        {children(dismiss)}
        <div data-row="dismiss"><button onClick={dismiss}><Icon name="back" />{s.back}</button></div>
      </div>
    </dialog>}
  </>
}
