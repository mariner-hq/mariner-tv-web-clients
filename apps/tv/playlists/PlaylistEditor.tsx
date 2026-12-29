import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Playlists } from '../api/playlists.ts'
import { editable, type Definition } from '../api/playlistRules.ts'
import { Icon } from '../Icon.tsx'
import { focusControl } from '../remote.ts'
import { strings } from '../strings.ts'
import { definition, initialRules, newRule, next, sorts, type Incomplete, type Rule } from './rules.ts'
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
  async function save(body: Definition) {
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
  return { saving, message, save, show }
}

function useRules(initial: Definition) {
  const [rules, set] = useState(() => initialRules(initial))
  const [invalid, mark] = useState<Incomplete>()
  useLayoutEffect(() => {
    if (!invalid) return
    const field = document.querySelector<HTMLElement>('.playlist [aria-invalid=true]')
    focusControl(field)
    field?.scrollIntoView({ block: 'center' })
  }, [invalid])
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
  function change(rule: Rule, updated: Rule) {
    if (invalid?.row === rule.key) mark(undefined)
    set(rules.map(row => row === rule ? updated : row))
  }
  function remove(rule: Rule, index: number) {
    const neighbor = rules[index + 1] ?? rules[index - 1]
    target.current = neighbor ? `rule-${String(neighbor.key)}` : 'add'
    if (invalid?.row === rule.key) mark(undefined)
    set(rules.filter(row => row !== rule))
  }
  return { rules, invalid, mark, add, change, remove }
}

function Form(props: Props & { initial: Definition }) {
  const { initial, api, cancel } = props
  const [name, rename] = useState(initial.name)
  const [match, toggle] = useState(initial.rules?.conjunction ?? 'and')
  const [order, sort] = useState(initial.sorts)
  const current = sorts.find(token => token === (order.join(',') || 'title_asc'))
  const { saving, message, save, show } = useSave(props)
  const { rules, invalid, mark, add, change, remove } = useRules(initial)
  function submit() {
    const body = definition(name, match, rules, order)
    if ('row' in body) {
      show('')
      mark(body)
    } else void save(body)
  }
  function cycle() {
    const token = next(sorts, current ?? 'title_asc')
    if (token) sort([token])
  }
  return <fieldset disabled={saving} class="editor-panel">
    <label for="playlist-name">{l.name}</label>
    {invalid?.row === 'name' && <div role="alert">{l.invalid}</div>}
    <div data-row="name">
      <input id="playlist-name" dir="auto" aria-invalid={invalid?.row === 'name'} value={name}
        onInput={e => { if (invalid?.row === 'name') mark(undefined); rename(e.currentTarget.value) }} />
    </div>
    <div data-row="match">
      <button onClick={() => { toggle(match === 'and' ? 'or' : 'and') }}>{l[match]}</button>
      <button disabled={!current} onClick={cycle}>{l.sort}: {l[current ?? 'custom']}</button>
    </div>
    {!rules.length && <p><Icon name="libraries" />{l.all}</p>}
    {rules.map((rule, index) => <RuleRow key={rule.key} rule={rule} api={api} invalid={invalid?.row === rule.key}
      change={updated => { change(rule, updated) }} remove={() => { remove(rule, index) }} />)}
    <div data-row="add"><button disabled={rules.length >= 256} onClick={add}><Icon name="add" />{l.add}</button></div>
    {message && <div role="alert">{message}</div>}
    <div data-row="save">
      <button onClick={submit}><Icon name="check" />{saving ? l.saving : l.save}</button>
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
  return <section class="list-editor playlist">
    <header>
      <Icon name="playlist" />
      <div>
        <h1>{id ? strings.editList : strings.createList}</h1>
        {initial && <p>{l.hint}</p>}
      </div>
    </header>
    {initial ? <Form {...props} initial={initial} /> :
      <div data-row="load">
        <p role="status">{message}</p>
        {message === strings.failed &&
          <button onClick={() => { show(strings.loading); retry(attempt + 1) }}>{strings.retry}</button>}
        <button onClick={cancel}>{l.cancel}</button>
      </div>}
  </section>
}
