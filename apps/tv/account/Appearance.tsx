import { useEffect, useState } from 'preact/hooks'
import { saveProfile, themes } from '../api/profile.ts'
import { strings as s } from '../strings.ts'
import { isAvatar } from './avatar.ts'
import type { IdentityProps } from './Identity.tsx'
import { labels as l } from './options.ts'
import { Popup } from './Popup.tsx'

interface Props extends IdentityProps {
  contrast: boolean
  toggle: () => void
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase() || 'M'
}

export function Portrait({ profile }: Pick<Props, 'profile'>) {
  const [failed, fail] = useState('')
  const key = profile.avatar_key
  return <b aria-hidden="true">{isAvatar(key) && failed !== key
    ? <img src={`avatars/${key}.webp`} alt="" onError={() => { fail(key) }} />
    : initials(profile.display_name)}</b>
}

const keys = ['38', '39']
for (let i = 1; i <= 37; i++) {
  for (const suffix of ['', '-1', '-2']) {
    const key = String(i) + suffix
    if (isAvatar(key)) keys.push(key)
  }
}

type Select = (id: string | null) => void
function Gallery({ profile, select }: Pick<Props, 'profile'> & { select: Select }) {
  const options = [null, ...keys]
  const rows = []
  for (let i = 0; i < options.length; i += 7) {
    rows.push(<div key={i} data-row="avatars">
      {options.slice(i, i + 7).map(key => <button key={key ?? 'initials'}
        aria-label={key ? `${l.avatar} ${key}` : l.initials}
        aria-pressed={key === (profile.avatar_key ?? null)} onClick={() => { select(key) }}>
        {key ? <img src={`avatars/${key}.webp`} alt="" /> : initials(profile.display_name)}
      </button>)}
    </div>)
  }
  return <>{rows}</>
}

function Catalog({ viewer, profile, select }: Props & { select: Select }) {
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
  return <>
    <p>{l.themeHint}</p>
    {[{ id: null, name: l.standard }, ...items].map(({ id, name }) =>
      <div key={id ?? ''} data-row="themes">
        <button aria-pressed={id === (profile.theme_id ?? null)} onClick={() => { select(id) }}>{name}</button>
      </div>)}
  </>
}

function Picker(props: Props & { avatar: boolean; close: () => void }) {
  const { nav, avatar, viewer, profile, update, close } = props
  const [status, set] = useState<'idle' | 'busy' | 'failed'>('idle')
  async function save(id: string | null) {
    if (nav.busy.current) return
    nav.busy.current = true
    set('busy')
    try {
      const edit = avatar ? { avatar_key: id } : { theme_id: id }
      const saved = await saveProfile(viewer.identity, profile.id, edit)
      update(saved)
      if (!avatar && (saved.theme_id === 'high-contrast') !== props.contrast) props.toggle()
      close()
    } catch { set('failed') }
    finally { nav.busy.current = false }
  }
  const select: Select = id => { void save(id) }
  return <div class="panel">
    <div data-row="appearance">
      <button data-dismiss onClick={() => { if (!nav.busy.current) close() }}>{s.back}</button>
      <strong>{avatar ? l.avatar : l.theme}</strong>
      {status === 'busy' && <span role="status">{l.saving}</span>}
      {status === 'failed' && <span role="alert">{s.changeFailed}</span>}
    </div>
    {avatar ? <Gallery profile={profile} select={select} /> : <Catalog {...props} select={select} />}
  </div>
}

export function Appearance(props: Props) {
  return <>
    <Popup label={l.avatar}>{close => <Picker {...props} avatar close={close} />}</Popup>
    <Popup label={l.theme}>{close => <Picker {...props} avatar={false} close={close} />}</Popup>
  </>
}
