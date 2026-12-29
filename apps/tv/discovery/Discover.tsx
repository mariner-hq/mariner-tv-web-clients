import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Discovery, Filters } from '../api/discovery.ts'
import { focusControl, remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'
import { Icon } from '../Icon.tsx'
import { Choices, Directory, Year } from './Choices.tsx'
import { Shortcuts } from './Shortcuts.tsx'
import { labels as l } from './labels.ts'

interface Props {
  api: Discovery
  libraryId: string | undefined
  term: string
  filters: Filters | undefined
  apply: (term: string, filters: Filters) => void
}

const fields = ['sort', 'genre', 'year', 'watched', 'person', 'kind'] as const
type Field = typeof fields[number]

function favoriteFilter(filters: Filters) {
  const next = { ...filters }
  if (filters.favorites) delete next.favorites
  else next.favorites = true
  return next
}

function needsHint(libraryId: string | undefined, filters: Filters) {
  return !libraryId && Object.keys(filters).some(key => key !== 'kind')
}

function label(field: Field, filters: Filters) {
  if (filters[field] === undefined) return l[field]
  switch (field) {
    case 'genre':
    case 'person': return filters[field].name
    case 'watched': return filters.watched ? l.seen : l.unseen
    case 'year': return filters.year
    case 'kind':
    case 'sort': return l[filters[field]]
  }
}

function Panel({ field, filters, api, select }: {
  field: Field
  filters: Filters
  api: Discovery
  select: (next: Filters) => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    focusControl(panel.current?.querySelector<HTMLElement>('input,button'))
  }, [field])
  const props = { filters, select }
  return <div ref={panel} class="filter-panel">
    {field === 'year' && <Year {...props} />}
    {(field === 'genre' || field === 'person') && <Directory {...props} field={field} api={api} />}
    {(field === 'kind' || field === 'sort' || field === 'watched') && <Choices {...props} field={field} />}
    {filters[field] !== undefined && <div data-row="remove">
      <button data-key="remove" onClick={() => { select({}) }}>{l.remove} · {l[field]}</button>
    </div>}
  </div>
}

export function Discover({ api, libraryId, term, filters = {}, apply }: Props) {
  const [text, setText] = useState(term)
  const [field, setField] = useState<Field>()
  const trigger = useRef<HTMLButtonElement>()
  const active = !!term || !!Object.keys(filters).length
  function close() {
    setField(undefined)
    focusControl(trigger.current)
  }
  function select(value: Filters) {
    if (!field) return
    const { [field]: previous, ...next } = filters
    close()
    if (previous === undefined && !Object.keys(value).length) return
    apply(text.trim(), { ...next, ...value })
  }
  return <div class="discovery" onKeyDown={event => {
    if (!field || ![27, 461, 10009].includes(remoteCode(event))) return
    event.preventDefault()
    event.stopPropagation()
    close()
  }}>
    <form data-row="search" onSubmit={event => {
      event.preventDefault()
      apply(text.trim(), filters)
    }}>
      <input data-key="query" aria-label={s.find} placeholder={s.find} maxLength={256}
        value={text} onInput={event => { setText(event.currentTarget.value) }} />
      <button data-key="submit"><Icon name="search" />{libraryId ? s.searchLibrary : s.search}</button>
    </form>
    <div data-row="filters" class="rail">
      {fields.filter(key => !libraryId || key !== 'kind').map(key =>
        <button key={key} data-key={key} aria-expanded={key === field} aria-pressed={filters[key] !== undefined}
          onClick={event => {
            trigger.current = event.currentTarget
            setField(key === field ? undefined : key)
          }}>{filters[key] !== undefined && <Icon name="check" />}
          <span>{label(key, filters)}</span><Icon name="chevronDown" /></button>)}
      <button data-key="favorites" aria-pressed={!!filters.favorites}
        onClick={() => { apply(text.trim(), favoriteFilter(filters)) }}><Icon name="favorites" /><span>{l.favorites}</span></button>
      {active && <button data-key="clear" onClick={() => { apply('', {}) }}><Icon name="restart" />{l.clear}</button>}
    </div>
    {field && <Panel key={field} api={api} field={field} filters={filters} select={select} />}
    {!libraryId && !active && !field && <Shortcuts select={next => { apply(text.trim(), next) }} />}
    {needsHint(libraryId, filters) && <p>{l.hint}</p>}
  </div>
}
