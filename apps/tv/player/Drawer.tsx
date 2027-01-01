import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { remoteCode } from '../remote.ts'
import { Icon } from '../Icon.tsx'
import { strings as s } from '../strings.ts'

interface Props {
  title: string
  label: string
  description?: string
  pin: (open: boolean) => void
  back?: (() => void) | undefined
  icon: 'captions' | 'speed' | 'quality' | 'playlist' | 'audio' | 'chat'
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

function pageIndex(code: number, current: number, size: number, count: number) {
  if (code === 36) return 0
  if (code === 35) return count - 1
  const forward = code === 34 || code === (document.documentElement.dir === 'rtl' ? 37 : 39)
  return Math.max(0, Math.min(current + (forward ? size : -size), count - 1))
}

function pageChoice(event: KeyboardEvent) {
  const active = event.target
  if (!(active instanceof HTMLButtonElement) || !active.closest('[data-row=choice]')) return
  const code = remoteCode(event)
  if (![33, 34, 35, 36, 37, 39].includes(code)) return
  const list = active.closest<HTMLElement>('.choices')
  if (!list) return
  const choices = Array.from(list.querySelectorAll<HTMLButtonElement>('[data-row=choice] button:enabled'))
  if (choices.length < 8 && (code === 37 || code === 39)) return
  const size = Math.max(1, Math.floor(list.clientHeight / active.offsetHeight) - 2)
  event.preventDefault()
  choices[pageIndex(code, choices.indexOf(active), size, choices.length)]?.focus()
}

export function Drawer({ title, label, description, pin, icon, children, back }: Props) {
  const [open, show] = useState(false)
  const nested = useRef(back)
  nested.current = back
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const dismiss = () => {
    if (nested.current) { nested.current(); return }
    dialog.current?.close()
    show(false)
    trigger.current?.focus()
  }
  useLayoutEffect(() => {
    if (!open) return
    dialog.current?.showModal()
    pin(true)
    dialog.current?.querySelector<HTMLElement>('[data-row=choice] [aria-pressed=true], [data-row=message] input')?.focus()
    const key = (event: KeyboardEvent) => {
      if (![27, 461, 10009].includes(remoteCode(event))) {
        pageChoice(event)
        return
      }
      event.preventDefault()
      event.stopImmediatePropagation()
      dismiss()
    }
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('keydown', key, true)
      pin(false)
    }
  }, [open, pin])
  return <>
    <button ref={trigger} aria-haspopup="dialog" aria-expanded={open} aria-description={description}
      onClick={() => { show(true) }}>
      <Icon name={icon} />{label}
      {description && <strong aria-hidden="true">{description}</strong>}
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
