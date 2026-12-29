import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Playlists } from '../api/playlists.ts'
import { editable, type Definition } from '../api/playlistRules.ts'
import { focusControl } from '../remote.ts'
import { strings } from '../strings.ts'
import { definition, initialRules, newRule, next, sorts } from './rules.ts'
import { RuleRow } from './RuleRow.tsx'
import { labels as l } from './strings.ts'

interface Props {
  api: Playlists
  id: string | undefined
  done: (id: string, name: string) => void
  cancel: () => void
}

function useSave({ api, id, done }: Props) {
  const active = useRef(true)
  const [message, show] = useState('')
  const [saving, busy] = useState(false)
  useLayoutEffect(() => () => { active.current = false }, [])
  useLayoutEffect(() => {
    if (message) focusControl(document.querySelector<HTMLElement>('.playlist [data-row=save] button'))
  }, [message])
  async function save(body: Definition | undefined) {
    if (!body) {
      show(l.invalid)
      return
    }
    busy(true)
    show('')
    try {
      const saved = await (id ? api.update(id, body) : api.create(body))
      if (active.current) done(saved.id, saved.name)
    } catch {
      if (!active.current) return
      busy(false)
      show(l.failed)
    }
  }
  return { saving, message, save }
}

function Form(props: Props & { initial: Definition }) {
  const { initial, api, cancel } = props
  const [name, rename] = useState(initial.name)
  const [rules, set] = useState(() => initialRules(initial))
  const [match, toggle] = useState(initial.rules?.conjunction ?? 'and')
  const [order, sort] = useState(initial.sorts)
  const current = sorts.find(token => token === (order.join(',') || 'title_asc'))
  const { saving, message, save } = useSave(props)
  const counter = useRef(rules.length)
  const target = useRef('name')
  useLayoutEffect(() => {
    if (target.current) focusControl(document.querySelector<HTMLElement>(`.playlist [data-row="${target.current}"] > :first-child`))
    target.current = ''
  }, [rules])
  function add() {
    const rule = newRule(counter.current++)
    target.current = `rule-${String(rule.key)}`
    set([...rules, rule])
  }
  function cycle() {
    const token = next(sorts, current ?? 'title_asc')
    if (token) sort([token])
  }
  return <fieldset disabled={saving}>
    <div data-row="name">
      <input aria-label={l.name} placeholder={l.name} value={name} onInput={e => { rename(e.currentTarget.value) }} />
    </div>
    <div data-row="match">
      <button onClick={() => { toggle(match === 'and' ? 'or' : 'and') }}>{l[match]}</button>
      <button disabled={!current} onClick={cycle}>{l.sort}: {l[current ?? 'custom']}</button>
    </div>
    {!rules.length && <p>{l.all}</p>}
    {rules.map(rule => <RuleRow key={rule.key} rule={rule} api={api}
      change={updated => { set(rules.map(row => row === rule ? updated : row)) }}
      remove={() => { target.current = 'add'; set(rules.filter(row => row !== rule)) }} />)}
    <div data-row="add"><button disabled={rules.length >= 256} onClick={add}>{l.add}</button></div>
    {message && <div role="alert">{message}</div>}
    <div data-row="save">
      <button onClick={() => { void save(definition(name, match, rules, order)) }}>{saving ? l.saving : l.save}</button>
      <button onClick={cancel}>{l.cancel}</button>
    </div>
  </fieldset>
}

export function PlaylistEditor(props: Props) {
  const { id, api, cancel } = props
  const [initial, set] = useState<Definition | undefined>(id ? undefined : { name: '', rules: null, sorts: [] })
  const [attempt, retry] = useState(0)
  const [message, show] = useState(strings.loading)
  useEffect(() => {
    if (!id) return
    let active = true
    void api.get(id).then(editable).then(data => {
      if (!active) return
      if (data) set(data)
      else show(l.unsupported)
    }, () => { if (active) show(strings.failed) })
    return () => { active = false }
  }, [api, id, attempt])
  useLayoutEffect(() => {
    if (!initial) focusControl(document.querySelector<HTMLElement>('.playlist button'))
  }, [initial, message])
  return <section class="playlist">
    <h1>{id ? strings.editList : strings.createList}</h1>
    {initial ? <><p>{l.hint}</p><Form {...props} initial={initial} /></> :
      <div data-row="load">
        <p role="status">{message}</p>
        {message === strings.failed &&
          <button onClick={() => { show(strings.loading); retry(attempt + 1) }}>{strings.retry}</button>}
        <button onClick={cancel}>{l.cancel}</button>
      </div>}
  </section>
}
