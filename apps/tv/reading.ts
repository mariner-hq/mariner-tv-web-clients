const key = 'mariner.tv.reading'

export function restoreReading() {
  try { document.documentElement.classList.toggle('reading', localStorage.getItem(key) === '1') }
  catch { /* Storage can be disabled by the TV. */ }
  return () => { document.documentElement.classList.remove('reading') }
}

export function setReading(enabled: boolean) {
  document.documentElement.classList.toggle('reading', enabled)
  try { localStorage.setItem(key, enabled ? '1' : '0'); return true }
  catch { return false }
}
