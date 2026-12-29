import type { FocusRow, FocusTarget } from '../navigation/index.ts'

export function focusRow(overrides: Partial<FocusRow> = {}): FocusRow {
  return { id: 'continue', items: ['film', 'episode'], ...overrides }
}

export function focusTarget(overrides: Partial<FocusTarget> = {}): FocusTarget {
  return { row: 'continue', item: 'episode', ...overrides }
}
