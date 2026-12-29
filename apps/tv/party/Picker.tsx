import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../Icon.tsx'
import { cardId, type Card } from '../browse/cards.ts'
import { focusControl, remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'
import { load, type Query, type Results, type Sources } from './pickerData.ts'
import { PickerGrid } from './PickerGrid.tsx'

export type { Sources }
interface Props extends Sources { busy: boolean; create: (id: string) => void; close: () => void; cancel: () => void }
interface View { query: Query; results?: Results; failed?: boolean; focus?: string }
const names: Record<string, string> = {
  en: 'Quick picks', de: 'Schnellauswahl', es: 'Selección rápida', fr: 'Sélection rapide',
  pt: 'Escolha rápida', ar: 'اختيارات سريعة',
}

function useBack(back: () => void) {
  useLayoutEffect(() => {
    function key(event: KeyboardEvent) {
      const code = remoteCode(event)
      if (code === 13 && event.repeat) { event.preventDefault(); return }
      if (![27, 461, 10009].includes(code)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) back()
    }
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('keydown', key, true) }
  })
}

function resultTarget(root: Element, focus?: string) {
  const cards = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-key]'))
  return cards.find(card => card.dataset.key === focus) ?? cards[0] ??
    root.querySelector<HTMLElement>('.pick-pages button') ?? root.querySelector('input')
}

function place({ query, results, failed, focus }: View) {
  const root = document.querySelector('.picking')
  if (!root) return
  const quick = !query.parent && !query.term && !query.kind
  if (!results && !failed) {
    focusControl(root.querySelector<HTMLElement>(quick ? 'input' : '.pick-loading'))
    return
  }
  // A slow response must not interrupt typing or navigation to another filter.
  if (!focus && root.querySelector('input:focus,button:focus')) return
  focusControl(resultTarget(root, focus))
}

function usePicker(props: Props) {
  const stack = useRef<View[]>([])
  const [view, set] = useState<View>({ query: { term: '', offset: 0 } })
  const { query, results } = view
  useLayoutEffect(() => {
    if (results) return
    let active = true
    void load(props, query).then(page => {
      if (active) set({ query, results: page })
    }, () => { if (active) set({ query, failed: true }) })
    return () => { active = false }
  }, [query])
  useLayoutEffect(() => { place(view) }, [view])
  function back() {
    props.cancel()
    const previous = stack.current.pop()
    if (previous) set(previous)
    else props.close()
  }
  useBack(back)
  function choose(card: Card) {
    if (!results || props.busy) return
    if (card.kind === 'item') { props.create(card.id); return }
    stack.current.push({ ...view, focus: cardId(card) })
    set({ query: { ...query, parent: card, series: query.series ?? card.title, offset: 0 } })
  }
  function search(next: Query) {
    stack.current = []
    set({ query: next })
  }
  const page = (offset: number) => { set({ query: { ...query, offset: Math.max(0, offset) } }) }
  return { view, choose, back, search, page }
}

function Search({ query, search }: { query: Query; search: (next: Query) => void }) {
  const [draft, edit] = useState(query.term)
  const quick = names[document.documentElement.lang] ?? names.en
  return <>
    <form data-row="search" onSubmit={event => {
      event.preventDefault()
      if (draft.trim()) search({ term: draft.trim(), offset: 0 })
    }}>
      <input aria-label={s.find} placeholder={s.find} value={draft} dir="auto"
        onInput={event => { edit(event.currentTarget.value) }} />
      <button disabled={!draft.trim()}><Icon name="search" />{s.search}</button>
    </form>
    {!query.parent && <div data-row="pick-filter">
      {([undefined, 'movie', 'tv'] as const).map(kind =>
        <button key={kind ?? 'quick'} aria-pressed={!query.term && query.kind === kind} onClick={() => {
          edit('')
          search(kind ? { term: '', offset: 0, kind } : { term: '', offset: 0 })
        }}>{kind === 'movie' ? s.films : kind === 'tv' ? s.series : quick}</button>)}
    </div>}
  </>
}

function Pages({ view, page }: { view: View; page: (offset: number) => void }) {
  const { query: { offset }, failed, results } = view
  if (failed) return <div data-row="manage" class="pick-pages">
    <p role="alert">{s.failed}</p><button onClick={() => { page(offset) }}>{s.retry}</button>
  </div>
  if (!results) return <p class="pick-loading" tabIndex={-1} role="status" onKeyDown={event => {
    if (remoteCode(event) !== 38) return
    event.preventDefault()
    focusControl(document.querySelector<HTMLElement>('.picking [data-row=pick-filter] button') ??
      document.querySelector<HTMLInputElement>('.picking input'))
  }}>{s.loading}</p>
  const { choices, total, limit } = results
  return <div data-row="manage" class="pick-pages">
    {!choices.length && <p role="status">{s.noResults}</p>}
    {offset > 0 && <button onClick={() => { page(offset - limit) }}>{s.earlier}</button>}
    {offset + limit < total && <button onClick={() => { page(offset + limit) }}>{s.later}</button>}
  </div>
}

export function Picker(props: Props) {
  const { view, choose, back, search, page } = usePicker(props)
  const { query: { series, parent }, results } = view
  const episodes = parent?.kind === 'season'
  return <>
    <img class="pick-cinema" src="cinema.svg" alt="" />
    <header class="pick-header" data-row="pick-header">
      <h1><Icon name="party" /> {labels().create}</h1>
      <button onClick={back}><Icon name="back" /> {s.back}</button>
    </header>
    <Search query={view.query} search={search} />
    {parent && <h2><bdi>{series}</bdi> · {episodes && <><bdi>{parent.title}</bdi> · </>}
      {episodes ? s.episodeList : s.seasons}</h2>}
    {results && <PickerGrid cards={results.choices} wide={episodes} busy={props.busy} choose={choose} />}
    <Pages view={view} page={page} />
  </>
}
