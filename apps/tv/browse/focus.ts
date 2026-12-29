import { restoreFocus, type FocusTarget } from '../../../packages/navigation/index.ts'
import { focusControl } from '../remote.ts'

export function currentFocus(): FocusTarget | undefined {
  const active = document.activeElement
  const row = active?.closest('[data-row]')?.getAttribute('data-row')
  const item = active?.getAttribute('data-key')
  if (row && item) return { row, item }
  return undefined
}

export function focusPage(previous?: FocusTarget) {
  const rows = Array.from(document.querySelectorAll<HTMLElement>('article [data-row]'))
    .map(row => {
      const buttons = Array.from(row.querySelectorAll<HTMLElement>('[data-key]:enabled'))
      return { id: row.dataset.row ?? '', items: buttons.map(b => b.dataset.key ?? ''), buttons }
    })
  const moved = previous?.row.startsWith('line:')
    ? rows.find(row => row.items.includes(previous.item)) : undefined
  const selected = restoreFocus(rows, moved && previous ? { ...previous, row: moved.id } : previous)
  const row = rows.find(candidate => candidate.id === selected?.row)
  const button = row?.buttons.find(candidate => candidate.dataset.key === selected?.item)
  focusControl(button ?? document.querySelector<HTMLElement>('[aria-current=page]'))
}
