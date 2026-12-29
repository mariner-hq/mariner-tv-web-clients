import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Catalog } from '../api/catalog.ts'
import type { Discovery } from '../api/discovery.ts'
import { focusControl, remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'

interface Choice { id: string; label: string; kind: 'show' | 'season' | 'item' }
interface Query { parent?: Choice | undefined; term: string; offset: number; focus?: string }
interface Results { choices: Choice[]; total: number; limit: number }
export interface Sources { catalog: Catalog; discovery: Discovery }
interface Props extends Sources { create: (id: string) => void; close: () => void; cancel: () => void }

async function load({ catalog, discovery }: Sources, { parent, term, offset }: Query): Promise<Results> {
  const choices: Choice[] = []
  if (parent?.kind === 'show') {
    const { seasons } = await catalog.show(parent.id)
    for (const season of seasons) {
      const label = season.name || `${s.season} ${String(season.season_number)}`
      choices.push({ id: season.id, label, kind: 'season' })
    }
    return { choices, total: choices.length, limit: choices.length }
  }
  if (parent) {
    const page = await catalog.episodes(parent.id, offset)
    for (const item of page.items) {
      if (item.missing_since != null) continue
      const label = `${s.episode} ${String(item.episode_number ?? '')} · ${item.title || s.untitled}`
      choices.push({ id: item.id, label, kind: 'item' })
    }
    return { ...page, choices }
  }
  return searchTitles(discovery, term, offset)
}

async function searchTitles(discovery: Discovery, term: string, offset: number) {
  const choices: Choice[] = []
  const page = await discovery.search(term, offset)
  for (const row of page.items) {
    if (row.kind === 'music' || (row.kind === 'movie' && row.item.missing_since != null)) continue
    const item = row.kind === 'movie' ? row.item : row.show
    const label = (item.title || s.untitled) + (item.year ? ` (${String(item.year)})` : '')
    choices.push({ id: item.id, label, kind: row.kind === 'tv' ? 'show' : 'item' })
  }
  return { ...page, choices }
}

function useResults(api: Sources, query: Query) {
  const [results, show] = useState<Results>()
  const [failed, fail] = useState(false)
  useLayoutEffect(() => {
    let active = true
    show(undefined)
    fail(false)
    if (!query.term) return
    void load(api, query).then(page => { if (active) show(page) }, () => { if (active) fail(true) })
    return () => { active = false }
  }, [api.catalog, api.discovery, query])
  useLayoutEffect(() => {
    const rows = Array.from(document.querySelectorAll<HTMLButtonElement>('.party [data-row=join] button'))
    const target = rows.find(row => row.dataset.id === query.focus) ?? rows[0]
    focusControl(target ?? document.querySelector<HTMLElement>('.party input,.party button:enabled'))
  }, [results, failed])
  return { results, failed, loading: query.term && !failed && !results }
}

function Search({ term, search }: { term: string; search: (value: string) => void }) {
  const [draft, edit] = useState(term)
  return <form data-row="search" onSubmit={event => {
    event.preventDefault()
    if (draft.trim()) search(draft.trim())
  }}>
    <input aria-label={s.find} placeholder={s.find} value={draft} dir="auto"
      onInput={event => { edit(event.currentTarget.value) }} />
    <button disabled={!draft.trim()}>{s.search}</button>
  </form>
}

function Actions({ results, failed, offset, page, back }: {
  results: Results | undefined; failed: boolean; offset: number; page: (delta: number) => void; back: () => void
}) {
  return <div data-row="manage">
    {failed && <button onClick={() => { page(0) }}>{s.retry}</button>}
    {results && offset > 0 && <button onClick={() => { page(-results.limit) }}>{s.earlier}</button>}
    {results && offset + results.limit < results.total && <button onClick={() => { page(results.limit) }}>{s.later}</button>}
    <button onClick={back}>{s.back}</button>
  </div>
}

function action(kind: Choice['kind']) {
  return kind === 'item' ? labels().create : kind === 'show' ? s.seasons : s.episodeList
}

export function Picker(props: Props) {
  const stack = useRef<Query[]>([])
  const [query, open] = useState<Query>({ term: '', offset: 0 })
  const { results, failed, loading } = useResults(props, query)
  const { parent, term, offset } = query
  function back() {
    props.cancel()
    const previous = stack.current.pop()
    if (previous) open(previous)
    else props.close()
  }
  useLayoutEffect(() => {
    function key(event: KeyboardEvent) {
      if (![27, 461, 10009].includes(remoteCode(event))) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) back()
    }
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('keydown', key, true) }
  })
  function choose(choice: Choice) {
    if (choice.kind === 'item') {
      props.create(choice.id)
      return
    }
    stack.current.push({ ...query, focus: choice.id })
    open({ parent: choice, term, offset: 0 })
  }
  const page = (delta: number) => { open({ parent, term, offset: Math.max(0, offset + delta) }) }
  return <>
    <h1>{labels().create} · <bdi>{parent?.label ?? s.find}</bdi></h1>
    {!parent && <Search term={term} search={text => { open({ term: text, offset: 0 }) }} />}
    {failed && <p role="alert">{s.failed}</p>}
    {loading && <p role="status">{s.loading}</p>}
    {results?.choices.length === 0 && <p role="status">{s.noResults}</p>}
    {results?.choices.map(choice => <div data-row="join" key={choice.id}>
      <button data-id={choice.id} onClick={() => { choose(choice) }}>
        <strong>{action(choice.kind)}</strong>
        <span><bdi>{choice.label}</bdi></span>
      </button>
    </div>)}
    <Actions results={results} failed={failed} offset={offset} page={page} back={back} />
  </>
}
