import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Artwork } from '../Artwork.tsx'
import { Icon } from '../Icon.tsx'
import { focusControl } from '../remote.ts'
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

export function Rail({ row, nav, preview }: Props) {
  const [offset, setOffset] = useState(() => start(row, nav))
  const first = offset < row.cards.length ? offset : 0
  const rail = useRef<HTMLDivElement>(null)
  const moving = useRef(0)
  useLayoutEffect(() => {
    if (!moving.current || !rail.current) return
    const buttons = rail.current.querySelectorAll<HTMLButtonElement>('.tile')
    focusControl(buttons[moving.current > 0 ? 0 : buttons.length - 1])
    moving.current = 0
  }, [offset])
  const move = (delta: number) => {
    moving.current = delta
    setOffset(first + delta)
  }
  return <section>
    {row.title && <h2>{row.title}</h2>}
    <div ref={rail} class={row.wide ? 'rail wide' : 'rail'} data-row={row.id}>
      {first > 0 && <button class="step" onClick={() => { move(-limit) }}>{s.earlier}</button>}
      {row.cards.slice(first, first + limit).map(card =>
        <button class="tile" data-key={cardId(card)} key={cardId(card)} data-kind={card.kind}
          onFocus={() => { preview?.(cardId(card)) }}
          onClick={() => { nav.open(card) }}>
          {card.favorite && <span class="heart" aria-label={s.favorites}><Icon name="favorites" /></span>}
          {poster(card, !!row.wide)}
          {!!card.fraction && <progress value={card.fraction} max={1} />}
          <b dir="auto">{card.title}</b>{card.caption && <small>{card.caption}</small>}
        </button>)}
      {first + limit < row.cards.length && <button class="step" onClick={() => { move(limit) }}>{s.later}</button>}
    </div>
  </section>
}
