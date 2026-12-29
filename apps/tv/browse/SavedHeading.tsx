import { Artwork } from '../Artwork.tsx'
import { Icon } from '../Icon.tsx'
import type { View } from './cards.ts'

interface Props {
  kind: 'collection' | 'playlist' | 'collections' | 'favorites'
  title: string
  view: View | undefined
}

export function SavedHeading({ kind, title, view }: Props) {
  const covers = view?.rows[0]?.cards.filter(card => card.poster).slice(0, 4)
  return <header class="saved-heading">
    <Icon name={kind === 'collection' ? 'collections' : kind} />
    <h1 dir="auto">{title}</h1>
    <div class="mosaic" aria-hidden="true">
      {covers?.map(card => <Artwork key={card.id} art={card} class="jacket" />)}
    </div>
  </header>
}
