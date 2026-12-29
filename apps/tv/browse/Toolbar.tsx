import { useState } from 'preact/hooks'
import { pageSize } from '../api/catalog.ts'
import { Discovery } from '../deferred.tsx'
import { strings as s } from '../strings.ts'
import type { Navigation } from './navigation.ts'
import { PeopleControls } from './People.tsx'
import { together } from '../party/title.ts'
import type { Viewer } from './viewer.ts'

const orders = [
  { sort: '', label: 'added' }, { sort: 'title_asc', label: 'title' },
  { sort: 'year_desc', label: 'year' }, { sort: 'rating_desc', label: 'rating' },
] as const

function FavoriteSort({ nav }: { nav: Navigation }) {
  const { route } = nav.current
  const index = Math.max(0, orders.findIndex(value => value.sort === route.sort))
  const next = orders[(index + 1) % orders.length]
  return <div data-row="sort">
    <button data-key="order" onClick={() => {
      if (next) nav.replace({ ...route, sort: next.sort, offset: 0 })
    }}>{s.sort}: {s[orders[index]?.label ?? 'added']}</button>
  </div>
}

function initialSearch({ current: { route, focus } }: Navigation) {
  return route.destination.kind === 'search' && !focus && !route.term && !route.filters
}

export function Toolbar({ nav, viewer }: { nav: Navigation; viewer: Viewer }) {
  const { route } = nav.current
  const { destination, term, filters } = route
  const { kind } = destination
  if (kind === 'favorites') return <FavoriteSort nav={nav} />
  if (kind === 'people') return <PeopleControls nav={nav} />
  if (kind === 'search' || kind === 'library') {
    return <>
      <Discovery libraryId={kind === 'library' ? destination.id : undefined} api={viewer.discovery}
        initial={initialSearch(nav)}
        term={term} filters={filters} apply={(text, next) => { nav.replace({ destination, offset: 0, term: text, filters: next }) }} />
      {kind === 'search' && !term && !Object.keys(filters ?? {}).length && <div data-row="directories">
        {(['genres', 'people'] as const).map(key => <button data-key={key} key={key}
          onClick={() => { nav.open({ kind: key, id: key, title: s[key] }) }}>{s[key]}</button>)}
        <button data-key="party" onClick={() => { nav.together({}) }}>{together()}</button>
      </div>}
    </>
  }
  return <Manage nav={nav} />
}

function Manage({ nav }: { nav: Navigation }) {
  const { destination } = nav.current.route
  const { kind } = destination
  if (kind === 'collections') return <div data-row="manage">
    <button data-key="create" onClick={() => { nav.manage({ kind: 'collection' }) }}>{s.createGroup}</button>
    <button data-key="smart" onClick={() => { nav.manage({ kind: 'playlist' }) }}>{s.createList}</button>
  </div>
  if (kind !== 'collection' && kind !== 'playlist') return null
  return <div data-row="manage">
    <button data-key="edit" onClick={() => { nav.manage({ kind, id: destination.id }) }}>
      {kind === 'collection' ? s.editGroup : s.editList}
    </button>
    <button data-key="delete" onClick={() => { nav.manage({ kind: 'delete', target: destination }) }}>
      {kind === 'collection' ? s.deleteGroup : s.deleteList}
    </button>
  </div>
}

export function Paging({ nav, total }: { nav: Navigation; total: number }) {
  const { route } = nav.current
  const { offset } = route
  const [page, change] = useState('')
  if (total <= pageSize && !offset) return null
  const count = Math.max(1, Math.ceil(total / pageSize))
  const move = (start: number) => { nav.replace({ ...route, offset: start }) }
  return <form data-row="pages" onSubmit={event => {
    event.preventDefault()
    const n = Number(page)
    if (Number.isInteger(n) && n > 0 && n <= count) move((n - 1) * pageSize)
  }}>
    {offset > 0 && <button type="button" data-key="prev" onClick={() => { move(offset - pageSize) }}>{s.earlier}</button>}
    <strong>{Math.floor(offset / pageSize) + 1} / {count}</strong>
    {offset + pageSize < total && <button type="button" data-key="next" onClick={() => { move(offset + pageSize) }}>{s.later}</button>}
    {count > 2 && <>
      <input data-key="page" type="number" aria-label={s.jump} min={1} max={count} required value={page}
        onInput={event => { change(event.currentTarget.value) }} />
      <button data-key="jump">{s.jump}</button>
    </>}
  </form>
}
