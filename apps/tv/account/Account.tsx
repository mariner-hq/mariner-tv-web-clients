import { useEffect, useRef, useState } from 'preact/hooks'
import type { Preference } from '../api/preferences.ts'
import { remoteCode } from '../remote.ts'
import { switchLanguage } from '../language.ts'
import { strings as s } from '../strings.ts'
import { controls, labels as l, type Option } from './options.ts'
import { Identity, type IdentityProps } from './Identity.tsx'
import { Sessions } from './Sessions.tsx'
import { Activity } from './Activity.tsx'
import { Devices } from './Devices.tsx'

interface Props extends IdentityProps {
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
  const dirty = choice?.value !== pref.value
  const change = (step: number) => {
    if (nav.busy.current) return
    set('idle')
    select((index + step + items.length) % items.length)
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
      if (saved.key === 'interface.language' && typeof saved.value === 'string') switchLanguage(saved.value)
    } catch { set('failed') }
    finally { nav.busy.current = false }
  }
  return <section>
    <div data-row={pref.key} aria-busy={status === 'busy'}>
      <strong>{row.title}
        <small aria-live="polite">{dirty ? l.pending : pref.source === 'default' ? l.standard : l.saved}</small>
      </strong>
      <button aria-label={`${row.title} −`} onClick={() => { change(-1) }}>−</button>
      <output>{choice?.name}</output>
      <button aria-label={`${row.title} +`} onClick={() => { change(1) }}>+</button>
      <button aria-disabled={!dirty} onClick={() => {
        if (choice && dirty) void save(choice)
      }}>{status === 'busy' ? l.saving : l.save}</button>
      <button onClick={() => { void save() }}>{l.reset}</button>
    </div>
    {status === 'failed' && <p role="alert">{s.changeFailed}</p>}
  </section>
}

function ProfileSettings({ viewer, nav }: Pick<Props, 'viewer' | 'nav'>) {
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
    {['interface', 'playback', 'subtitles', 'home'].map(group => {
      const settings = rows.filter(row => row.pref.key.startsWith(`${group}.`))
      if (!settings.length) return null
      return <div key={group} class="preferences">
        {group !== 'interface' && <h3>{heading(group)}</h3>}
        {settings.map(row => <Setting key={row.pref.key} row={row} nav={nav} viewer={viewer} />)}
      </div>
    })}
  </>
}

function heading(group: string) {
  if (group === 'playback') return l.playback
  if (group === 'subtitles') return s.captions
  return s.home
}

function reveal(panel: HTMLElement, target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return
  const popup = target.closest('dialog')
  if (popup) {
    const box = target.getBoundingClientRect()
    const bounds = popup.getBoundingClientRect()
    if (box.bottom > bounds.bottom || box.top < bounds.top) target.scrollIntoView({ block: 'center' })
    return
  }
  const section = target.closest('section')
  if (!section) {
    panel.scrollTop = 0
    return
  }
  const box = section.getBoundingClientRect()
  const margin = panel.clientHeight * .1
  if (box.top < margin) panel.scrollTop += box.top - margin
  else if (box.bottom > panel.clientHeight - margin) panel.scrollTop += box.bottom - panel.clientHeight + margin
}

export function Account(props: Props) {
  const { nav, origin, toggle, contrast, signOut } = props
  const keyboard = useRef(false)
  const [editing, edit] = useState(false)
  return <div class="account" role="dialog" aria-modal="true" aria-label={l.title}
    onKeyDown={event => {
      keyboard.current = true
      if (editing && [27, 461, 10009].includes(remoteCode(event))) {
        event.preventDefault()
        if (!nav.busy.current) edit(false)
      }
    }}
    onMouseMove={() => { keyboard.current = false }}
    onMouseDown={() => { keyboard.current = false }}
    onFocusIn={event => { if (keyboard.current) reveal(event.currentTarget, event.target) }}>
    <div class="panel">
      <header class="persona">
        <b aria-hidden="true">{initials(props.profile.display_name)}</b>
        <div><h2>{l.title} · {props.profile.display_name}</h2>
          <small>Mariner {document.documentElement.dataset.version} · {origin}</small>
        </div>
      </header>
      <div data-row="account">
        <button onClick={nav.back}>{s.back}</button>
        <button onClick={toggle}>{contrast ? s.dark : s.contrast}</button>
        <button data-key="identity" aria-expanded={editing} onClick={() => { if (!nav.busy.current) edit(!editing) }}>{l.name}</button>
        <Sessions viewer={props.viewer} />
        <Devices viewer={props.viewer} />
        <Activity {...props} />
        <button onClick={() => { if (!nav.busy.current) signOut() }}>{s.signOut}</button>
      </div>
      <Identity {...props} editing={editing} close={() => { edit(false) }} />
      <ProfileSettings {...props} />
    </div>
  </div>
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase() || 'M'
}
