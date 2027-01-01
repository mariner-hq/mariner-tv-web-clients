import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { saveProfile, themes } from '../api/profile.ts'
import { strings as s } from '../strings.ts'
import { isAvatar } from '../avatar.ts'
import type { IdentityProps } from './Identity.tsx'
import { labels as l } from './options.ts'
import { Popup } from './Popup.tsx'
import { ThemePreview } from './ThemePreview.tsx'

export interface AppearanceProps extends IdentityProps {
  theme: string
  apply: (theme: string) => void
}

function tvName(id: string | null, name: string) {
  if (id === 'high-contrast') return s.contrast
  return id && ['forest', 'kid', 'mariner-light', 'midnight-cinema', 'paper', 'turtle', 'vaporwave'].includes(id)
    ? name : s.dark
}

export function Contrast({ theme, apply }: AppearanceProps) {
  const contrast = theme === 'high-contrast'
  return <button onClick={() => { apply(contrast ? 'mariner-dark' : 'high-contrast') }}>
    {contrast ? s.dark : s.contrast}<small>{l.current}</small>
  </button>
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase() || 'M'
}

export function Portrait({ profile }: Pick<IdentityProps, 'profile'>) {
  const [failed, fail] = useState('')
  const key = profile.avatar_key
  return <b aria-hidden="true">{isAvatar(key) && failed !== key
    ? <img src={`avatars/${key}.webp`} alt="" onError={() => { fail(key) }} />
    : initials(profile.display_name)}</b>
}

const keys: (string | null)[] = [null, '38', '39']
for (let i = 1; i <= 37; i++) {
  for (const suffix of ['', '-1', '-2']) {
    const key = String(i) + suffix
    if (isAvatar(key)) keys.push(key)
  }
}

type Select = (id: string | null) => void

function columns() {
  return window.innerWidth < 1100 ? 6 : 7
}

function Gallery({ profile, select }: Pick<IdentityProps, 'profile'> & { select: Select }) {
  const [width, resize] = useState(columns)
  const grid = useRef<HTMLDivElement>(null)
  const focus = useRef<string>()
  useLayoutEffect(() => {
    const root = grid.current
    if (focus.current) root?.querySelector<HTMLButtonElement>(`[data-avatar="${focus.current}"]`)?.focus()
    function adjust() {
      const active = document.activeElement
      focus.current = active instanceof HTMLElement && root?.contains(active) ? active.dataset.avatar : undefined
      resize(columns())
    }
    window.addEventListener('resize', adjust)
    return () => { window.removeEventListener('resize', adjust) }
  }, [width])
  const current = isAvatar(profile.avatar_key) ? profile.avatar_key : null
  const rows = []
  for (let i = 0; i < keys.length; i += width) {
    rows.push(<div key={i} data-row="avatars">
      {keys.slice(i, i + width).map(key => <button key={key ?? 'initials'} data-avatar={key ?? 'initials'}
        aria-label={key ? `${l.avatar} ${key}` : l.initials}
        aria-pressed={key === current} autofocus={!!key && key === current} onClick={() => { select(key) }}>
        {key ? <img src={`avatars/${key}.webp`} alt="" loading={i < width * 2 || key === current ? 'eager' : 'lazy'}
          decoding="async" /> : initials(profile.display_name)}
      </button>)}
    </div>)
  }
  return <div ref={grid}>{rows}</div>
}

function Catalog({ viewer, profile, select, apply, nav }: AppearanceProps & { select: Select }) {
  const [items, set] = useState<Awaited<ReturnType<typeof themes>>>()
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    void themes(viewer.identity).then(result => { if (active) set(result) }, () => { if (active) fail(true) })
    return () => { active = false }
  }, [viewer, attempt])
  if (!items) return failed ? <div data-row="retry"><span role="alert">{s.failed}</span>
    <button onClick={event => {
      event.currentTarget.closest('dialog')?.querySelector<HTMLButtonElement>('[data-dismiss]')?.focus()
      fail(false)
      retry(attempt + 1)
    }}>{s.retry}</button>
  </div> : <p role="status">{s.loading}</p>
  const current = profile.theme_id ?? null
  return <div class="theme-catalog">
    <ThemePreview />
    <div class="theme-list">
      {current && !items.some(item => item.id === current) && <p role="status">{current} · {s.unavailable}</p>}
      {[{ id: null, name: l.standard, description: null }, ...items].map(({ id, name, description }) =>
        <div key={id ?? ''} data-row="themes">
          <button aria-pressed={id === current} onClick={() => { select(id) }}
            onFocus={() => { if (!nav.busy.current) apply(id ?? 'mariner-dark') }}>
            <span class="swatch" aria-hidden="true" data-theme={id ?? 'mariner-dark'} />
            <span><bdi>{name}</bdi>{description && <small>{description}</small>}
              {name !== tvName(id, name) && <small>{l.current} · {tvName(id, name)}</small>}
            </span>
          </button>
        </div>)}
    </div>
  </div>
}

function Picker(props: AppearanceProps & { avatar: boolean; close: () => void }) {
  const { nav, avatar, viewer, profile, update, close } = props
  const [status, set] = useState<'idle' | 'busy' | 'failed'>('idle')
  const original = useRef(props.theme)
  function restore() {
    if (!avatar) props.apply(original.current)
  }
  async function save(id: string | null) {
    if (nav.busy.current) return
    nav.busy.current = true
    set('busy')
    try {
      const edit = avatar ? { avatar_key: id } : { theme_id: id }
      const saved = await saveProfile(viewer.identity, profile.id, edit)
      update(saved)
      if (!avatar) props.apply(saved.theme_id ?? 'mariner-dark')
      close()
    } catch { restore(); set('failed') }
    finally { nav.busy.current = false }
  }
  const select: Select = id => { void save(id) }
  return <div class="panel">
    <div data-row="appearance">
      <button data-dismiss onClick={() => { if (!nav.busy.current) { restore(); close() } }}>{s.back}</button>
      <strong>{avatar ? l.avatar : l.theme}</strong>
      {status === 'busy' && <span role="status">{l.saving}</span>}
      {status === 'failed' && <span role="alert">{s.changeFailed}</span>}
    </div>
    {avatar ? <Gallery profile={profile} select={select} /> : <Catalog {...props} select={select} />}
  </div>
}

export function Appearance(props: AppearanceProps) {
  return <>
    <Popup label={l.avatar}>{close => <Picker {...props} avatar close={close} />}</Popup>
    <Popup label={l.theme}>{close => <Picker {...props} avatar={false} close={close} />}</Popup>
  </>
}
