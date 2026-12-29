import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Collection, Collections, Target } from '../api/collections.ts'
import { focusControl } from '../remote.ts'
import { strings as s } from '../strings.ts'
import { labels as l } from './strings.ts'

interface Props {
  api: Collections
  id: string | undefined
  item: (Target & { title: string }) | undefined
  done: (id: string, name: string) => void
  cancel: () => void
}

interface Initial {
  name: string
  choices: Collection[]
}

async function load({ api, id, item }: Props): Promise<Initial> {
  if (item) return { choices: await api.choices(item), name: '' }
  return { choices: [], name: id ? (await api.detail(id)).name : '' }
}

export function CollectionEditor(props: Props) {
  const { item, id } = props
  return <Screen key={item ? `${item.kind}:${item.id}` : id ?? 'new'} {...props} />
}

function Screen(props: Props) {
  const { item, id, cancel } = props
  const [initial, setInitial] = useState<Initial>()
  const [attempt, retry] = useState(0)
  const [failed, setFailed] = useState(false)
  useLayoutEffect(() => {
    let active = true
    void load(props).then(value => {
      if (active) setInitial(value)
    }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [attempt])
  useLayoutEffect(() => {
    if (!initial) focusControl(document.querySelector<HTMLElement>('.collection-editor button'))
  }, [initial, failed])

  return <section class="collection-editor">
    <h1>{item ? l.add : id ? l.edit : l.create}</h1>
    {item && <p>{item.title}</p>}
    {initial ? <Editor {...props} {...initial} /> : <>
      {failed ? <p role="alert">{s.failed}</p> : <p role="status">{s.loading}</p>}
      <div data-row="">
        {failed && <button onClick={() => { setFailed(false); retry(attempt + 1) }}>{s.retry}</button>}
        <button onClick={cancel}>{l.cancel}</button>
      </div>
    </>}
  </section>
}

function Editor({ api, id, item, done, cancel, name, choices }: Props & Initial) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [pending, setPending] = useState<{ target: Collection; created: boolean }>()
  const [draft, change] = useState(name)
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!busy) focusControl(root.current?.querySelector<HTMLElement>(problem && !pending ? 'input' : 'button,input'))
  }, [busy, pending, problem])

  async function add(target: Collection, created = false) {
    setBusy(true)
    try {
      if (item && !target.contains_target) await api.add(target.id, item)
      if (root.current) done(target.id, target.name)
    } catch {
      setProblem(created ? `${l.created} ${l.addFailed}` : l.addFailed)
      setPending({ target, created })
      setBusy(false)
    }
  }

  async function save(value: string) {
    setBusy(true)
    setProblem('')
    try {
      const target = id && !item ? await api.rename(id, value) : await api.create(value)
      if (root.current) await add(target, true)
    } catch {
      setProblem(l.saveFailed)
      setBusy(false)
    }
  }

  return <div ref={root}>
    {busy ? <p role="status">{l.saving}</p> : pending ? <>
      <h2>{pending.target.name}</h2>
      <p role="alert">{problem}</p>
      <div data-row="">
        <button onClick={() => { void add(pending.target, pending.created) }}>{s.retry}</button>
        <button onClick={cancel}>{l.cancel}</button>
      </div>
    </> : <Fields {...{ choices, name: draft, change, item, cancel, problem, save, add }} />}
  </div>
}

interface FieldsProps extends Initial, Pick<Props, 'item' | 'cancel'> {
  problem: string
  change: (value: string) => void
  save: (name: string) => Promise<void>
  add: (target: Collection) => Promise<void>
}

function Fields({ choices, name: value, change, item, cancel, problem, save, add }: FieldsProps) {
  const [invalid, setInvalid] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  return <>
    {item && !choices.length && <p>{l.empty}</p>}
    {choices.map(target => <div data-row="" key={target.id}>
      <button class="collection-choice" onClick={() => { void add(target) }}>
        {target.name}{target.contains_target && <small>{l.member}</small>}
      </button>
    </div>)}
    {item && <h2>{l.create}</h2>}
    <form onSubmit={event => {
      event.preventDefault()
      if (value.trim()) void save(value.trim())
      else {
        setInvalid(true)
        focusControl(input.current)
      }
    }}>
      <label data-row="">{l.name}
        <input ref={input} value={value} onInput={event => {
          change(event.currentTarget.value)
          setInvalid(false)
        }} />
      </label>
      {(invalid || problem) && <p role="alert">{invalid ? l.required : problem}</p>}
      <div data-row="">
        <button>{item ? l.createAndAdd : l.save}</button>
        <button type="button" onClick={cancel}>{l.cancel}</button>
      </div>
    </form>
  </>
}
