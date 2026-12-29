import { useEffect, useLayoutEffect, useState } from 'preact/hooks'
import type { Catalog, PeopleOptions, Person } from '../api/catalog.ts'
import { Artwork } from '../Artwork.tsx'
import { strings as s } from '../strings.ts'
import { cardId, entryCard, type Card, type Target, type View } from './cards.ts'
import { currentFocus, focusPage } from './focus.ts'
import type { Navigation } from './navigation.ts'
import { labels } from './PeopleLabels.ts'
import { Rail } from './Rail.tsx'

const roles: PeopleOptions['role'][] = ['', 'actor', 'director', 'writer']
const orders: PeopleOptions['sort'][] = ['credits', 'name', 'recent']

export function PeopleControls({ nav }: { nav: Navigation }) {
  const { route } = nav.current
  const { role, sort } = route.people ?? { role: '', sort: 'credits' }
  const apply = (people: PeopleOptions) => { nav.replace({ ...route, people, offset: 0 }) }
  return <div data-row="sort">
    <button data-key="role" onClick={() => { apply({ role: roles[roles.indexOf(role) + 1] ?? '', sort }) }}>
      {labels.role}: {labels[role || 'all']}
    </button>
    <button data-key="order" onClick={() => { apply({ role, sort: orders[orders.indexOf(sort) + 1] ?? 'credits' }) }}>
      {s.sort}: {labels[sort]}
    </button>
  </div>
}

export function PersonHeader({ api, target, view }: { api: Catalog; target: Target; view: View }) {
  const [person, setPerson] = useState<Person>()
  useEffect(() => {
    let active = true
    void api.person(target.id).then(value => {
      if (active) setPerson(value)
    }).catch(() => undefined)
    return () => { active = false }
  }, [api, target.id, view])
  return <section class="person">
    <Artwork class="portrait" art={{ poster: person?.headshot_url }} />
    <div>
      <h1>{person?.name || target.title}</h1>
      <small>{labels.count}: {person?.credit_count ?? view.total}</small>
    </div>
  </section>
}

export function RelatedTitles({ api, view, nav }: { api: Catalog; view: View; nav: Navigation }) {
  const [cards, setCards] = useState<Card[]>([])
  useEffect(() => {
    if (!view.related) return
    let active = true
    void api.related(view.related.id, view.related.genre).then(page => {
      if (!active) return
      setCards(page.items.filter(entry => entry.kind !== 'music').map(entryCard)
        .filter(card => card.id !== view.hero?.id).slice(0, 20))
    }).catch(() => undefined)
    return () => { active = false }
  }, [api, view])
  useLayoutEffect(() => {
    const focus = nav.current.focus
    if (focus?.row === 'related' && currentFocus()?.item === 'play' &&
      cards.some(card => cardId(card) === focus.item)) focusPage(focus)
  }, [cards])
  return cards.length ? <Rail nav={nav} row={{ id: 'related', title: labels.related, cards }} /> : null
}
