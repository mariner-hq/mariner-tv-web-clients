type Pack = Record<string, object>
const host: Window & { MarinerLocales?: Record<string, Pack> } = window
const packs: Record<string, Pack> = {}
host.MarinerLocales = packs
const updates: (() => void)[] = []
const device = navigator.language.toLowerCase().split('-')[0] ?? 'en'
let current = 'en'
let requested = 0

// Keep references held by deferred screens live across profile changes.
export function localized<T extends object>(scope: string, es: T, en: T): T {
  const labels = { ...en }
  const update = () => Object.assign(labels, en, packs[current]?.[scope] ?? (current === 'es' ? es : undefined))
  updates.push(update)
  return update()
}

function activate(code: string) {
  current = code
  for (const update of updates) update()
  document.documentElement.lang = code
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr'
  window.dispatchEvent(new Event('mariner-language'))
}

export function switchLanguage(value: string) {
  const id = ++requested
  const code = value || device
  if (code === current) return
  if (!['es', 'fr', 'de', 'pt', 'ar'].includes(code) || packs[code]) {
    activate(packs[code] ? code : 'en')
    return
  }
  const script = document.createElement('script')
  script.src = `locale-${code}.js`
  script.onload = script.onerror = () => {
    script.remove()
    if (id === requested) activate(packs[code] ? code : 'en')
  }
  document.head.appendChild(script)
}
