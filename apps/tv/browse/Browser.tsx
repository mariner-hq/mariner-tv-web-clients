import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { ArtworkProvider } from '../Artwork.tsx'
import { Icon } from '../Icon.tsx'
import { switchLanguage } from '../language.ts'
import type { Session } from '../api/session.ts'
import { transport } from '../api/transport.ts'
import { Video, Editing, Profile, Together } from '../deferred.tsx'
import { strings as s } from '../strings.ts'
import { useNavigation } from './navigation.ts'
import { Page } from './Page.tsx'
import { tabs } from './pages.ts'
import { viewer } from './viewer.ts'
import { together } from '../together.ts'
import { isAvatar } from '../avatar.ts'
import { restoreReading } from '../reading.ts'

interface Props {
  language: string
  session: Session
  message: string
  signOut: (result?: 'revoked') => void
  expire: () => void
}

function useViewerClient({ session, expire }: Props) {
  const active = useRef(true)
  useLayoutEffect(() => () => { active.current = false }, [])
  return useMemo(() => viewer(transport(session.origin, session.token, () => {
    if (active.current) expire()
  }), session.id), [session])
}

export function Browser(props: Props) {
  const { session, message, signOut } = props
  useLayoutEffect(restoreReading, [])
  const client = useViewerClient(props)
  const [, setResume] = useState(client.media.preferences.resumeMode)
  useLayoutEffect(() => {
    let active = true
    void client.media.preferences.list().then(rows => {
      if (active) setResume(client.media.preferences.resumeMode())
      const code = rows.find(row => row.key === 'interface.language')?.value
      if (active && !client.media.preferences.revision() && typeof code === 'string') switchLanguage(code)
    }).catch(() => undefined)
    return () => { active = false }
  }, [client])
  const nav = useNavigation()
  const [profile, update] = useState(session.user.profile)
  const [theme, apply] = useState(() => profile.theme_id ?? 'mariner-dark')
  const contrast = theme === 'high-contrast'
  const style = { class: contrast ? 'browse contrast' : 'browse', 'data-theme': theme }
  return <ArtworkProvider load={client.image} catalog={client.catalog}>
    {nav.party ? <Together media={client.shared} leaving={client.media.leaving} viewer={session.id} close={nav.back}
      catalog={client.catalog} discovery={client.discovery} item={nav.party.item} contrast={contrast} /> :
    nav.playing ? <Video key={nav.playing.id} selection={nav.playing} api={client.media} close={nav.back}
      next={nav.next} finish={nav.finish} contrast={contrast} /> :
      nav.editor ? <main {...style}><Editing viewer={client} nav={nav} action={nav.editor} /></main> :
      <main {...style}>
        <nav data-row="nav">
          <img src="logo.svg" alt="Mariner" />
          {nav.parent && <button onClick={nav.back}><Icon name="back" />{s.back}</button>}
          {tabs.map(tab => <button key={tab} onClick={() => { nav.select(tab) }}
            aria-current={nav.tab === tab ? 'page' : undefined}><Icon name={tab} />{s[tab]}</button>)}
          <button id="watch-party" data-key="watch-party" onClick={() => { nav.together({}) }}><Icon name="party" />{together()}</button>
          <button id="viewer" aria-expanded={nav.account} onClick={() => { nav.setAccount(!nav.account) }}>
            {isAvatar(profile.avatar_key) ? <img class="icon" alt="" src={`avatars/${profile.avatar_key}.webp`} /> :
              <Icon name="profile" />}{profile.display_name || session.user.username}
          </button>
        </nav>
        {message && <p role="alert">{message}</p>}
        {nav.account && <Profile nav={nav} viewer={client} origin={session.origin} profile={profile} update={update}
          theme={theme} apply={apply} signOut={signOut} />}
        <Page key={props.language + JSON.stringify(nav.current.route)} nav={nav} viewer={client} />
      </main>}
  </ArtworkProvider>
}
