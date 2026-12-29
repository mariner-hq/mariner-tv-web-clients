import { useEffect, useState } from 'preact/hooks'
import type { Discovery, Filters } from '../api/discovery.ts'
import { focusControl } from '../remote.ts'
import { strings as s } from '../strings.ts'
import { labels as l } from './labels.ts'

type Choice = NonNullable<Filters['genre']>
interface Options {
  filters: Filters
  select: (value: Filters) => void
}

function useDirectory(api: Discovery, field: 'genre' | 'person') {
  const [query, setQuery] = useState('')
  const [choices, setChoices] = useState<Choice[]>()
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const ready = field === 'genre' || !!query
  useEffect(() => {
    if (!ready) return
    let active = true
    const request = field === 'genre' ? api.filterGenres() : api.search(query, 0).then(page => page.people)
    void request.then(list => {
      if (active) setChoices(list)
    }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [api, field, query, retry])
  function load() {
    setChoices(undefined)
    setFailed(false)
    setRetry(retry + 1)
  }
  return { choices, loading: ready && !choices && !failed, failed, load, setQuery }
}

export function Directory({ api, field, filters, select }: Options & {
  api: Discovery
  field: 'genre' | 'person'
}) {
  const [name, setName] = useState('')
  const { choices, loading, failed, load, setQuery } = useDirectory(api, field)
  return <>
    {field === 'person' && <form data-row="person" onSubmit={event => {
      event.preventDefault()
      setQuery(name.trim())
      load()
    }}>
      <input data-key="name" aria-label={l.name} placeholder={l.name} value={name} maxLength={256}
        onInput={event => { setName(event.currentTarget.value) }} />
      <button data-key="find">{l.find}</button>
    </form>}
    {failed && <p role="alert">{s.failed}</p>}
    {loading && <p role="status">{s.loading}</p>}
    {choices?.length === 0 && <p role="status">{field === 'genre' ? s.empty : l.noPeople}</p>}
    <div class="rail" data-row="options">
      {failed && <button data-key="reload" onClick={() => {
        focusControl(document.querySelector<HTMLElement>('[data-row=filters] [aria-expanded=true]'))
        load()
      }}>{s.retry}</button>}
      {choices?.map(choice => <button key={choice.id} data-key={choice.id}
        aria-pressed={filters[field]?.id === choice.id}
        onClick={() => { select({ [field]: choice }) }}>{choice.name}</button>)}
    </div>
  </>
}

export function Year({ filters, select }: Options) {
  const [year, setYear] = useState(String(filters.year ?? ''))
  const [invalid, setInvalid] = useState(false)
  const current = new Date().getFullYear()
  return <>
    <form data-row="year" onSubmit={event => {
      event.preventDefault()
      if (/^[1-9]\d{3}$/.test(year)) select({ year: Number(year) })
      else setInvalid(true)
    }}>
      <input data-key="year" inputMode="numeric" maxLength={4} aria-label={l.year} placeholder={l.year}
        value={year} onInput={event => { setYear(event.currentTarget.value); setInvalid(false) }} />
      <button data-key="apply">{l.apply}</button>
    </form>
    {invalid && <p role="alert">{l.invalid}</p>}
    <div class="rail" data-row="years">
      {Array.from({ length: 10 }, (_, i) => current - i).map(value =>
        <button key={value} data-key={value} aria-pressed={filters.year === value}
          onClick={() => { select({ year: value }) }}>{value}</button>)}
    </div>
  </>
}

const sorts = ['title_asc', 'title_desc', 'added_desc', 'year_desc', 'year_asc', 'rating_desc', 'runtime_asc'] as const
const kinds = ['movie', 'tv', 'music'] as const

export function Choices({ field, filters, select }: Options & { field: 'sort' | 'kind' | 'watched' }) {
  return <div class="rail" data-row="options">
    {field === 'sort' && sorts.map(sort =>
      <button key={sort} data-key={sort} aria-pressed={filters.sort === sort}
        onClick={() => { select({ sort }) }}>{l[sort]}</button>)}
    {field === 'kind' && kinds.map(kind =>
      <button key={kind} data-key={kind} aria-pressed={filters.kind === kind}
        onClick={() => { select({ kind }) }}>{l[kind]}</button>)}
    {field === 'watched' && [false, true].map(watched =>
      <button key={String(watched)} data-key={String(watched)} aria-pressed={filters.watched === watched}
        onClick={() => { select({ watched }) }}>{watched ? l.seen : l.unseen}</button>)}
  </div>
}
