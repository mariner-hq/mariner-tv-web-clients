import { useEffect, useRef, useState } from 'preact/hooks'
import type { Preference } from '../api/preferences.ts'
import type { Navigation } from '../browse/navigation.ts'
import type { Viewer } from '../browse/viewer.ts'
import { strings as s } from '../strings.ts'
import { controls, labels as l, type Option } from './options.ts'

interface Props {
  viewer: Viewer
  nav: Navigation
  origin: string
  contrast: boolean
  toggle: () => void
  signOut: () => void
}

function Setting({ row, viewer, nav }: Pick<Props, 'viewer' | 'nav'> & { row: ReturnType<typeof controls>[number] }) {
  const [pref, update] = useState(row.pref)
  const [index, select] = useState(row.index)
  const [status, set] = useState<'idle' | 'busy' | 'failed'>('idle')
  const items: Option[] = row.items
  const choice = items[index]
  const change = (step: number) => {
    if (!nav.busy.current) select((index + step + items.length) % items.length)
  }
  async function save(option?: Option) {
    if (nav.busy.current) return
    nav.busy.current = true
    set('busy')
    try {
      const saved = await viewer.media.preferences.save(pref, option?.value)
      const next = items.findIndex(item => item.value === saved.value)
      if (next < 0) throw Error('Unsupported value')
      update(saved)
      select(next)
      set('idle')
    } catch { set('failed') }
    finally { nav.busy.current = false }
  }
  return <section>
    <div data-row={pref.key} aria-busy={status === 'busy'}>
      <strong>{row.title}{pref.source === 'default' && choice?.value === pref.value && <small>{l.standard}</small>}</strong>
      <button aria-label={`${row.title} −`} onClick={() => { change(-1) }}>−</button>
      <output>{choice?.name}</output>
      <button aria-label={`${row.title} +`} onClick={() => { change(1) }}>+</button>
      <button aria-disabled={choice?.value === pref.value} onClick={() => {
        if (choice && choice.value !== pref.value) void save(choice)
      }}>{status === 'busy' ? s.working : l.save}</button>
      <button onClick={() => { void save() }}>{l.reset}</button>
    </div>
    {status === 'failed' && <p role="alert">{s.changeFailed}</p>}
  </section>
}

function PlaybackSettings({ viewer, nav }: Pick<Props, 'viewer' | 'nav'>) {
  const [data, set] = useState<Preference[]>()
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    let active = true
    void viewer.media.preferences.list().then(result => {
      if (!active) return
      if (button.current === document.activeElement) document.querySelector<HTMLElement>('[data-row=account] button')?.focus()
      set(result)
    }, () => { if (active) fail(true) })
    return () => { active = false }
  }, [viewer, attempt])
  if (!data) return failed ? <div data-row="retry"><span>{s.failed}</span>
    <button ref={button} onClick={() => { retry(attempt + 1) }}>{s.retry}</button>
  </div> : <p role="status">{s.loading}</p>
  const rows = controls(data)
  if (!rows.length) return <p>{s.unavailable}</p>
  return <>
    <p>{l.note}</p>
    {rows.map(row => <Setting key={row.pref.key} row={row} nav={nav} viewer={viewer} />)}
  </>
}

export function Account(props: Props) {
  const { nav, origin, toggle, contrast, signOut } = props
  return <div class="account" role="dialog" aria-modal="true" aria-label={l.title}>
    <div class="panel">
      <div data-row="account">
        <button onClick={nav.back}>{s.back}</button>
        <button onClick={toggle}>{contrast ? s.dark : s.contrast}</button>
        <button onClick={() => { if (!nav.busy.current) signOut() }}>{s.signOut}</button>
      </div>
      <small>Mariner {document.documentElement.dataset.version} · {origin}</small>
      <h2>{l.title}</h2>
      <PlaybackSettings {...props} />
    </div>
  </div>
}
