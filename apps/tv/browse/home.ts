import { videoHome } from '../../../packages/home/index.ts'
import type { Feed } from '../api/catalog.ts'
import { strings as s } from '../strings.ts'
import { entryCard, itemCard, libraryCard, type Card, type View } from './cards.ts'

function recent({ library, recently_added }: Feed['recently_added'][number]) {
  const cards: Card[] = recently_added.map(entryCard)
  cards.push({ kind: 'library', id: library.id, title: library.name, caption: s.browseAll })
  return { id: `recent:${library.id}`, title: `${s.recent} · ${library.name}`, cards }
}

export function homeView(feed: Feed): View {
  const { continuing, upNext, spotlight } = videoHome(feed, Date.now())
  const cards = continuing.map(({ item, progress }) => {
    const card = itemCard(item)
    if (progress) {
      card.caption = [card.caption, `${String(Math.ceil(progress.remaining / 60))} ${s.minutes}`]
        .filter(Boolean).join(' · ')
    }
    return card
  })
  const view: View = {
    rows: [
      { id: 'continue', title: s.continuing, cards, wide: true },
      { id: 'next', title: s.next, cards: upNext.map(itemCard), wide: true },
      { id: 'featured', title: s.featured, cards: feed.featured.map(entryCard) },
      { id: 'libraries', title: s.myLibraries, cards: feed.libraries.map(libraryCard) },
      ...feed.recently_added.map(recent),
      { id: 'favorites', title: s.favorites, cards: feed.favorites.map(itemCard) },
    ].filter(row => row.cards.length),
  }
  if (spotlight?.kind === 'resume') {
    const card = cards.find(candidate => candidate.id === spotlight.item.id)
    if (card) view.hero = card
    view.label = s.continuing
  } else if (spotlight?.kind === 'next') {
    view.hero = itemCard(spotlight.item)
    view.label = s.next
  } else if (spotlight) {
    view.hero = entryCard(spotlight.entry)
    view.label = s.featured
  }
  return view
}
