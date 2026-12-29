type Platform = Window & {
  webOS?: { platformBack(): void }
  tizen?: {
    application: { getCurrentApplication(): { exit(): void } }
    tvinputdevice?: { registerKey(name: string): void; unregisterKey(name: string): void }
  }
}

export function mediaKeys(platform: Platform) {
  const device = platform.tizen?.tvinputdevice
  const keys = ['MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaStop', 'MediaRewind', 'MediaFastForward']
  function change(action: 'registerKey' | 'unregisterKey') {
    for (const key of keys) {
      try { device?.[action](key) } catch { /* Optional key unavailable on this remote. */ }
    }
  }
  change('registerKey')
  return () => { change('unregisterKey') }
}

export function platformBack(platform: Platform) {
  if (platform.tizen) platform.tizen.application.getCurrentApplication().exit()
  else if (platform.webOS) platform.webOS.platformBack()
  else if (document.documentElement.dataset.platform === 'webos') window.close()
}

export function focusControl(target?: HTMLElement | null) {
  if (!target) return
  target.focus({ preventScroll: true })
  if (target.closest(dialog)) return
  const box = target.getBoundingClientRect()
  const margin = window.innerHeight * 0.045
  if (box.top < margin) window.scrollBy(0, box.top - margin)
  else if (box.bottom > window.innerHeight - margin) {
    window.scrollBy(0, box.bottom - window.innerHeight + margin)
  }
  const rail = target.parentElement
  if (!rail?.classList.contains('rail')) return
  const bounds = rail.getBoundingClientRect()
  const inset = window.innerWidth * 0.006
  const safe = window.innerWidth * 0.05
  const left = Math.max(bounds.left + inset, safe)
  const right = Math.min(bounds.right - inset, window.innerWidth - safe)
  if (box.left < left) rail.scrollLeft += box.left - left
  else if (box.right > right) rail.scrollLeft += box.right - right
}

const controls = 'button:enabled,input:enabled'
const dialog = 'dialog[open],[role=dialog]'

export function surface() {
  return document.activeElement?.closest(dialog) ?? document.querySelector(dialog) ?? document.querySelector('main')
}

function center(control: HTMLElement) {
  const box = control.getBoundingClientRect()
  return box.left + box.width / 2
}

function vertical(source: HTMLElement, adjacent: HTMLElement[], current: Element) {
  const first = adjacent[0]
  if (!first) return
  const preview = source.parentElement?.dataset.preview
  if (preview && first.closest('.rail')) return adjacent.find(button => button.dataset.key === preview) ?? first
  if (!source.closest('.rail') || !first.closest('.rail')) {
    if (first.parentElement?.dataset.preview) return first
    return adjacent[Math.min(row(current).indexOf(source), adjacent.length - 1)]
  }
  return nearest(center(source), adjacent, first)
}

function nearest(column: number, adjacent: HTMLElement[], best: HTMLElement) {
  // Rail centers are ordered in either direction, even with mixed widths.
  let distance = Infinity
  for (const button of adjacent) {
    const delta = Math.abs(center(button) - column)
    if (delta >= distance) break
    best = button
    distance = delta
  }
  return best
}

function row(current: Element) {
  return Array.from(current.querySelectorAll<HTMLElement>(controls))
}

function horizontal(active: HTMLElement, current: Element, left: boolean) {
  const sibling = left ? active.previousElementSibling : active.nextElementSibling
  if (sibling instanceof HTMLElement && sibling.matches(controls)) return sibling
  const buttons = row(current)
  return buttons[buttons.indexOf(active) + (left ? -1 : 1)]
}

function neighbor(root: Element, current: Element, step: number) {
  const rows = Array.from(root.querySelectorAll('[data-row]'))
  for (let i = rows.indexOf(current) + step; i >= 0 && i < rows.length; i += step) {
    const buttons = rows[i]?.querySelectorAll<HTMLElement>(controls)
    if (buttons?.length) return Array.from(buttons)
  }
  return undefined
}

function move(code: number) {
  const root = surface()
  if (!root) return
  const active = document.activeElement
  const current = active?.closest('[data-row]')
  if (!current || !root.contains(current) || !(active instanceof HTMLElement)) {
    focusControl(root.querySelector<HTMLElement>(controls))
    return
  }
  if (code === 37 || code === 39) {
    focusControl(horizontal(active, current, (code === 37) !== reversed(current)))
    return
  }
  const adjacent = neighbor(root, current, code === 38 ? -1 : 1)
  if (adjacent) focusControl(vertical(active, adjacent, current))
}

function reversed(row: Element) {
  return document.documentElement.dir === 'rtl' && getComputedStyle(row).direction === 'rtl'
}

// Both vendors deliver their custom Back button as a numeric code.
export function remoteCode({ keyCode }: { keyCode: number }) {
  return keyCode
}

function editing(event: KeyboardEvent, code: number) {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return true
  const input = event.target
  if (!(input instanceof HTMLInputElement) || (code !== 37 && code !== 39)) return false
  return keepCaret(input, code)
}

function keepCaret(input: HTMLInputElement, code: number) {
  if (input.type === 'checkbox') return false
  if (input !== document.activeElement || input.selectionStart !== input.selectionEnd) return true
  return input.selectionStart !== (code === 37 ? 0 : input.value.length)
}

let pointerX = 0
let pointerY = 0
function hover(event: MouseEvent) {
  if (event.clientX === pointerX && event.clientY === pointerY) return
  pointerX = event.clientX
  pointerY = event.clientY
  const active = document.activeElement
  if (active instanceof HTMLInputElement && active.type !== 'checkbox') return
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLElement>('button:enabled')
  if (button && button !== active && surface()?.contains(button)) focusControl(button)
}

export function listenRemote(back: () => boolean) {
  const listener = (event: KeyboardEvent) => {
    const code = remoteCode(event)
    if (editing(event, code)) return
    if ([27, 461, 10009].includes(code)) {
      event.preventDefault()
      if (!event.repeat) handleBack(back)
    } else if (code === 13 && event.target instanceof HTMLInputElement && event.target.type === 'checkbox') {
      event.preventDefault()
      event.target.click()
    } else if (code >= 37 && code <= 40) {
      event.preventDefault()
      move(code)
    }
  }
  document.addEventListener('keydown', listener)
  // An outgoing screen can clean up after the incoming screen has mounted.
  const pointer = (event: MouseEvent) => { hover(event) }
  if (document.documentElement.dataset.platform === 'webos') document.addEventListener('mousemove', pointer)
  return () => {
    document.removeEventListener('keydown', listener)
    document.removeEventListener('mousemove', pointer)
  }
}

function handleBack(back: () => boolean) {
  const cancel = document.querySelector<HTMLButtonElement>('#cancel-exit')
  if (cancel) cancel.click()
  else if (!back() && document.documentElement.dataset.platform !== 'browser') {
    window.dispatchEvent(new Event('mariner-exit'))
  }
}
