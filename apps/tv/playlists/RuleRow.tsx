import { useEffect, useState } from 'preact/hooks'
import type { Playlists } from '../api/playlists.ts'
import { Icon } from '../Icon.tsx'
import { focusControl, remoteCode } from '../remote.ts'
import { strings } from '../strings.ts'
import { labels as l } from './strings.ts'
import { newRule, next, type Rule } from './rules.ts'

interface Props {
  api: Playlists
  rule: Rule
  change: (rule: Rule) => void
  remove: () => void
  invalid: boolean
}

function Genre({ api, rule, change, invalid }: Props) {
  const [attempt, retry] = useState(0)
  const [genres, set] = useState<Awaited<ReturnType<Playlists['genres']>>>()
  useEffect(() => {
    let active = true
    void api.genres().then(data => { if (active) set(data) }, () => { if (active) set([]) })
    return () => { active = false }
  }, [api, attempt])
  const current = genres?.find(genre => genre.id === rule.value)
  function cycle() {
    if (!genres) return
    if (!genres.length) {
      set(undefined)
      retry(attempt + 1)
      return
    }
    const id = next(genres.map(genre => genre.id), rule.value)
    if (id) change({ ...rule, value: id })
  }
  const label = current?.name ?? (rule.value ? strings.unavailable : l.choose)
  return <button class="genre-value" aria-invalid={invalid} aria-busy={!genres} onClick={cycle}>
    {!genres ? strings.loading : genres.length ? <bdi>{label}</bdi> : `${strings.unavailable} · ${strings.retry}`}
  </button>
}

function comparison({ field, alternate }: Rule) {
  if (field === 'watched') return alternate ? l.yes : l.no
  if (field === 'year') return alternate ? l.lte : l.gte
  if (field === 'genre') return alternate ? l.not_in : l.in
  return undefined
}

function modified(event: KeyboardEvent) {
  return event.isComposing || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey
}

function leaveInput(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
  const input = event.currentTarget
  if (modified(event)) return
  const code = remoteCode(event)
  if (code !== 37 && code !== 39) return
  event.stopPropagation()
  if (input.selectionStart !== input.selectionEnd) return
  const left = code === 37
  const start = left !== (getComputedStyle(input).direction === 'rtl')
  if (input.selectionStart !== (start ? 0 : input.value.length)) return
  const previous = left !== (document.documentElement.dir === 'rtl')
  const target = previous ? input.previousElementSibling : input.nextElementSibling
  event.preventDefault()
  if (target instanceof HTMLElement) focusControl(target)
}

export function RuleRow(props: Props) {
  const { rule, change, remove } = props
  const { key, field, alternate, value } = rule
  const operator = comparison(rule)
  return <>
    {props.invalid && <div role="alert">{l.invalid}</div>}
    <div class="playlist-rule" data-row={`rule-${String(key)}`}>
      <button onClick={() => { change(newRule(key, rule)) }}>{l[field]}</button>
      {operator && <button onClick={() => { change({ ...rule, alternate: !alternate }) }}>{operator}</button>}
      {field === 'genre' && <Genre {...props} />}
      {field !== 'genre' && field !== 'watched' &&
        <input aria-label={l[field]} aria-invalid={props.invalid} dir="auto" placeholder={l[field]} value={value}
          inputMode={field === 'title' ? 'text' : 'numeric'} onKeyDown={leaveInput}
          onInput={e => { change({ ...rule, value: e.currentTarget.value }) }} />}
      <button class="remove-rule" onClick={remove}><Icon name="close" />{l.remove}</button>
    </div>
  </>
}
