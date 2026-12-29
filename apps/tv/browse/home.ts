import { videoHome } from '../../../packages/home/index.ts'
import type { Feed } from '../api/catalog.ts'
import { strings as s } from '../strings.ts'
import { entryCard, itemCard, type View } from './cards.ts'

export function homeView(feed: Feed): View {
  const { continuing, upNext, spotlight } = videoHome(feed, Date.now())
  const cards = continuing.map(({ item, progress }) => {
    const card = itemCard(item)
    if (progress) {
      card.fraction = progress.fraction
      card.caption = [card.caption, `${String(Math.ceil(progress.remaining / 60))} ${s.minutes}`]
        .filter(Boolean).join(' · ')
    }
    return card
  })
  const view: View = {
    rows: [
      { id: 'continue', title: s.continuing, cards },
      { id: 'next', title: s.next, cards: upNext.map(itemCard) },
      ...feed.recently_added.map(({ library, recently_added }) => ({
        id: `recent:${library.id}`, title: `${s.recent} · ${library.name}`, cards: recently_added.map(entryCard),
      })),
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
