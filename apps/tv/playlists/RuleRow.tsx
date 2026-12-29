import { useEffect, useState } from 'preact/hooks'
import type { Playlists } from '../api/playlists.ts'
import { focusControl, remoteCode } from '../remote.ts'
import { strings } from '../strings.ts'
import { labels as l } from './strings.ts'
import { newRule, next, type Rule } from './rules.ts'

interface Props {
  api: Playlists
  rule: Rule
  change: (rule: Rule) => void
  remove: () => void
}

function Genre({ api, rule, change }: Props) {
  const [attempt, retry] = useState(0)
  const [genres, set] = useState<Awaited<ReturnType<Playlists['genres']>>>()
  useEffect(() => {
    let active = true
    void api.genres().then(data => { if (active) set(data) }, () => { if (active) set([]) })
    return () => { active = false }
  }, [api, attempt])
  const current = genres?.find(genre => genre.id === rule.value)
  function cycle() {
    if (!genres?.length) {
      set(undefined)
      retry(attempt + 1)
      return
    }
    const id = next(genres.map(genre => genre.id), rule.value)
    if (id) change({ ...rule, value: id })
  }
  if (!genres) return <span>{strings.loading}</span>
  const label = current?.name ?? (rule.value ? strings.unavailable : l.choose)
  return <button onClick={cycle}>{genres.length ? label : `${strings.unavailable} · ${strings.retry}`}</button>
}

function comparison({ field, alternate }: Rule) {
  if (field === 'watched') return alternate ? l.yes : l.no
  if (field === 'year') return alternate ? l.lte : l.gte
  if (field === 'genre') return alternate ? l.not_in : l.in
  return undefined
}

function leaveInput(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
  const input = event.currentTarget
  if (event.isComposing || input.selectionStart !== input.selectionEnd) return
  const code = remoteCode(event)
  if (code === 37 && input.selectionStart === 0 && input.previousElementSibling instanceof HTMLElement) {
    focusControl(input.previousElementSibling)
  }
  if (code === 39 && input.selectionEnd === input.value.length && input.nextElementSibling instanceof HTMLElement) {
    focusControl(input.nextElementSibling)
  }
}

export function RuleRow(props: Props) {
  const { rule, change, remove } = props
  const { key, field, alternate, value } = rule
  const operator = comparison(rule)
  return <div data-row={`rule-${String(key)}`}>
    <button onClick={() => { change(newRule(key, rule)) }}>{l[field]}</button>
    {operator && <button onClick={() => { change({ ...rule, alternate: !alternate }) }}>{operator}</button>}
    {field === 'genre' && <Genre {...props} />}
    {field !== 'genre' && field !== 'watched' &&
      <input aria-label={l[field]} placeholder={l[field]} value={value}
        inputMode={field === 'title' ? 'text' : 'numeric'} onKeyDown={leaveInput}
        onInput={e => { change({ ...rule, value: e.currentTarget.value }) }} />}
    <button onClick={remove}>{l.remove}</button>
  </div>
}
