import { Artwork } from '../Artwork.tsx'
import { Icon } from '../Icon.tsx'
import { cardId, type Card } from '../browse/cards.ts'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'

interface Props {
  cards: Card[]
  wide: boolean
  busy: boolean
  choose: (card: Card) => void
}

function action(card: Card) {
  if (card.kind === 'show') return s.seasons
  if (card.kind === 'season') return s.episodeList
  return labels().create
}

export function PickerGrid({ cards, wide, busy, choose }: Props) {
  const columns = wide ? 4 : 6
  const rows = []
  for (let i = 0; i < cards.length; i += columns) {
    rows.push(<div key={i} data-row="join" class={wide ? 'pick-row pick-wide' : 'pick-row'}>
      {cards.slice(i, i + columns).map(card =>
        <button key={cardId(card)} class="pick-card" data-key={cardId(card)} data-id={card.id}
          aria-disabled={busy} onClick={() => { choose(card) }}>
          <span class="pick-frame">
            <Artwork art={{ poster: card.poster, backdrop: card.backdrop }} wide={wide} class="pick-art" />
            {card.caption && <strong><Icon name={card.kind === 'item' ? 'party' : 'chevronRight'} /> {action(card)}</strong>}
          </span>
          <bdi>{card.title}</bdi>
          <small>{card.caption || action(card)}</small>
        </button>)}
    </div>)
  }
  return <section aria-busy={busy}>{rows}</section>
}
