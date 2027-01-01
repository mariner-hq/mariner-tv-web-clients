function revealWithin(panel: Element, target: Element, fraction: number) {
  const { top, bottom } = panel.getBoundingClientRect()
  const box = target.getBoundingClientRect()
  const margin = panel.clientHeight * fraction
  if (box.top < top + margin) panel.scrollTop += box.top - top - margin
  else if (box.bottom > bottom - margin) panel.scrollTop += box.bottom - bottom + margin
}

export function reveal(panel: HTMLElement, target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return
  const list = target.closest('.theme-list')
  if (list) {
    revealWithin(list, target, .04)
    return
  }
  const popup = target.closest('dialog')
  if (popup) {
    const box = target.getBoundingClientRect()
    const bounds = popup.getBoundingClientRect()
    const top = popup.querySelector('[data-row=appearance]')?.getBoundingClientRect().bottom ?? bounds.top
    if (box.bottom > bounds.bottom || box.top < top) target.scrollIntoView({ block: 'center' })
    return
  }
  const section = target.closest('section')
  if (section) revealWithin(panel, section, .1)
  else panel.scrollTop = 0
}
