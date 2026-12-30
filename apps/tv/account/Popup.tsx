import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { remoteCode } from '../remote.ts'

interface Props {
  label: string
  value?: string
  children: (close: () => void) => ComponentChildren
}

export function Popup({ label, value, children }: Props) {
  const [open, show] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    if (open) popup.current?.showModal()
  }, [open])
  function close() {
    popup.current?.close()
    show(false)
    trigger.current?.focus()
  }
  function dismiss() {
    popup.current?.querySelector<HTMLButtonElement>('[data-dismiss]')?.click()
  }
  return <>
    <button ref={trigger} aria-haspopup="dialog" aria-label={value && `${label}: ${value}`} onClick={() => { show(true) }}>
      {value ? <output dir="auto">{value}</output> : label}
    </button>
    {open && <dialog class="sessions" aria-label={label} ref={popup}
      onCancel={event => { event.preventDefault(); dismiss() }}
      onKeyDown={event => {
        if (![27, 461, 10009].includes(remoteCode(event))) return
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) dismiss()
      }}>
      {children(close)}
    </dialog>}
  </>
}

export function localTime(seconds: number) {
  return new Date(seconds * 1000).toLocaleString(document.documentElement.lang)
}
