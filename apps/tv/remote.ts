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

function platformBack(platform: Platform) {
  if (platform.tizen) platform.tizen.application.getCurrentApplication().exit()
  else if (platform.webOS) platform.webOS.platformBack()
  else if (document.documentElement.dataset.platform === 'webos') window.close()
}

export function focusControl(target?: HTMLElement | null) {
  if (!target) return
  target.focus()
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
  if (box.left < bounds.left + inset) rail.scrollLeft += box.left - bounds.left - inset
  else if (box.right > bounds.right - inset) rail.scrollLeft += box.right - bounds.right + inset
}

function move(code: number) {
  const rows = Array.from(document.querySelectorAll('[data-row]'))
    .map(row => Array.from(row.querySelectorAll<HTMLElement>('button:enabled,input:enabled')))
    .filter(row => row.length)
  const active = document.activeElement
  const y = rows.findIndex(row => row.some(control => control === active))
  const row = rows[y]
  if (!row) {
    focusControl(rows[0]?.[0])
    return
  }
  const x = row.findIndex(control => control === active)
  if (code === 37 || code === 39) {
    focusControl(row[x + (code === 37 ? -1 : 1)])
    return
  }
  const adjacent = rows[y + (code === 38 ? -1 : 1)]
  if (adjacent) focusControl(adjacent[Math.min(x, adjacent.length - 1)])
}

// Both vendors deliver their custom Back button as a numeric code.
export function remoteCode({ keyCode }: { keyCode: number }) {
  return keyCode
}

function editing(event: KeyboardEvent, code: number) {
  return event.isComposing || event.altKey || event.ctrlKey ||
    (event.target instanceof HTMLInputElement && (code === 37 || code === 39))
}

export function listenRemote(back: () => boolean) {
  const listener = (event: KeyboardEvent) => {
    const code = remoteCode(event)
    if (editing(event, code)) return
    if ([27, 461, 10009].includes(code)) {
      event.preventDefault()
      if (!event.repeat && !back()) platformBack(window)
    } else if (code === 13 && event.target instanceof HTMLInputElement && event.target.type === 'checkbox') {
      event.preventDefault()
      event.target.click()
    } else if (code >= 37 && code <= 40) {
      event.preventDefault()
      move(code)
    }
  }
  document.addEventListener('keydown', listener)
  return () => { document.removeEventListener('keydown', listener) }
}
