export interface FocusRow {
  readonly id: string
  readonly items: readonly string[]
}

export interface FocusTarget {
  readonly row: string
  readonly item: string
}

// A title can appear in several rails. Returning from Details should keep
// the viewer in the original rail even if Continue Watching has reordered.
export function restoreFocus(
  rows: readonly FocusRow[],
  previous?: FocusTarget,
): FocusTarget | undefined {
  let first: FocusTarget | undefined
  for (const row of rows) {
    const item = row.items[0]
    if (item === undefined) continue
    first ??= { row: row.id, item }
    if (row.id === previous?.row) {
      return row.items.includes(previous.item) ? previous : { row: row.id, item }
    }
  }
  return first
}
