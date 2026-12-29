import { restoreFocus, type FocusTarget } from '../../../packages/navigation/index.ts'
import { focusControl, remoteCode, surface } from '../remote.ts'
import { pageSize } from '../api/catalog.ts'
import type { Navigation } from './navigation.ts'
import type { View } from './cards.ts'

export function turnPage(nav: Navigation, view: View | undefined, event: KeyboardEvent) {
  if (!view?.total || event.defaultPrevented) return
  const { route } = nav.current
  const code = remoteCode(event)
  const direction = code === 34 ? 1 : -1
  const focus = currentFocus()
  if (![33, 34].includes(code) || !focus?.row.startsWith('line:')) return
  event.preventDefault()
  const offset = route.offset + direction * pageSize
  if (offset >= 0 && offset < view.total) nav.replace({ ...route, offset })
}

export function currentFocus(): FocusTarget | undefined {
  const active = document.activeElement
  const row = active?.closest('[data-row]')?.getAttribute('data-row')
  const item = active?.getAttribute('data-key')
  if (row && item) return { row, item }
  return undefined
}

export function focusPage(previous?: FocusTarget) {
  const root = surface()
  if (!root?.matches('main') || document.activeElement instanceof HTMLInputElement) return
  if (previous?.row === 'nav' && previous.item === 'watch-party') {
    focusControl(document.getElementById('watch-party'))
    return
  }
  restoreArticle(root, previous)
}

function restoreArticle(root: Element, previous?: FocusTarget) {
  const rows = Array.from(root.querySelectorAll<HTMLElement>('article [data-row]'))
    .map(row => {
      const buttons = Array.from(row.querySelectorAll<HTMLElement>('[data-key]:enabled'))
      return { id: row.dataset.row ?? '', items: buttons.map(b => b.dataset.key ?? ''), buttons }
    })
  const moved = previous?.row.startsWith('line:')
    ? rows.find(row => row.items.includes(previous.item)) : undefined
  const selected = restoreFocus(rows, moved && previous ? { ...previous, row: moved.id } : previous)
  const row = rows.find(candidate => candidate.id === selected?.row)
  const button = row?.buttons.find(candidate => candidate.dataset.key === selected?.item)
  focusControl(button ?? root.querySelector<HTMLElement>('nav [aria-current=page]'))
}
