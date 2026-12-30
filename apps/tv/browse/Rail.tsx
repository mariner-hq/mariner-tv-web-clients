import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Artwork } from '../Artwork.tsx'
import { Icon } from '../Icon.tsx'
import { focusControl, remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'
import { cardId, type Card, type Row } from './cards.ts'
import type { Navigation } from './navigation.ts'

const limit = 12

function poster(card: Card, wide: boolean) {
  if (card.kind === 'library') return <Icon name="libraries" />
  if (card.kind === 'collection') return <Icon name="collections" />
  if (card.kind === 'playlist') return <Icon name="playlist" />
  if (card.kind === 'genre' && !card.poster) return null
  const initials = card.title.trim().split(/\s+/, 2).map(word => Array.from(word)[0]).join('')
  return <div class="cover" data-initials={initials}>
    <Artwork class="poster" art={card} wide={wide} />
  </div>
}

function start(row: Row, nav: Navigation) {
  const focus = nav.current.focus
  if (focus?.row !== row.id) return 0
  const index = row.cards.findIndex(card => cardId(card) === focus.item)
  return Math.max(0, Math.floor(index / limit) * limit)
}

interface Props { row: Row; nav: Navigation; preview?: ((id: string) => void) | undefined }

function crossPage(event: KeyboardEvent) {
  const tile = event.target
  const code = remoteCode(event)
  if (!(tile instanceof HTMLButtonElement) || (code !== 37 && code !== 39)) return
  const forward = (code === 39) !== (document.documentElement.dir === 'rtl')
  const next = forward ? tile.nextElementSibling : tile.previousElementSibling
  if (next instanceof HTMLButtonElement && next.classList.contains('step')) {
    event.preventDefault()
    next.click()
  }
}

export function Rail({ row, nav, preview }: Props) {
  // A refresh can move the selected card across the twelve-card window.
  const [page, setPage] = useState<{ cards: Card[]; offset: number }>()
  const first = page?.cards === row.cards ? page.offset : start(row, nav)
  const rail = useRef<HTMLDivElement>(null)
  const moving = useRef(0)
  useLayoutEffect(() => {
    if (!moving.current || !rail.current) return
    const buttons = rail.current.querySelectorAll<HTMLButtonElement>('.tile')
    focusControl(buttons[moving.current > 0 ? 0 : buttons.length - 1])
    moving.current = 0
  }, [first])
  const move = (delta: number) => {
    moving.current = delta
    setPage({ cards: row.cards, offset: first + delta })
  }
  const cast = row.id === 'cast' && row.cards.length > limit
  return <section class="shelf">
    {row.title && <h2>{row.title}{cast && [' · ', first + 1, '–', Math.min(first + limit, row.cards.length), ' / ', row.cards.length]}</h2>}
    <div ref={rail} class={row.wide ? 'rail wide' : 'rail'} data-row={row.id} onKeyDown={cast ? crossPage : undefined}>
      {first > 0 && <button class="step" onClick={() => { move(-limit) }}>{s.earlier}</button>}
      {row.cards.slice(first, first + limit).map(card =>
        <button class="tile" data-key={cardId(card)} key={cardId(card)} data-kind={card.kind}
          onFocus={() => { preview?.(cardId(card)) }}
          onClick={() => { nav.open(card) }}>
          {card.favorite && <span class="heart" aria-label={s.favorites}><Icon name="favorites" /></span>}
          {poster(card, !!row.wide)}
          {row.wide && !card.unavailable && <span class="tile-play"><Icon name="play" /></span>}
          {!!card.fraction && <progress value={card.fraction} max={1} />}
          <b dir="auto">{card.title}</b>{card.caption && <small>{card.caption}</small>}
        </button>)}
      {first + limit < row.cards.length && <button class="step" onClick={() => { move(limit) }}>{s.later}</button>}
    </div>
  </section>
}
