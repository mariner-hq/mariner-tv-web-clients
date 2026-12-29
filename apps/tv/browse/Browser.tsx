import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { ArtworkProvider } from '../Artwork.tsx'
import { Icon } from '../Icon.tsx'
import { Account } from '../account/Account.tsx'
import type { Session } from '../api/session.ts'
import { transport } from '../api/transport.ts'
import { Video, Editing } from '../deferred.tsx'
import { strings as s } from '../strings.ts'
import { useNavigation } from './navigation.ts'
import { Page } from './Page.tsx'
import { tabs } from './pages.ts'
import { viewer } from './viewer.ts'

interface Props {
  session: Session
  message: string
  signOut: () => void
  expire: () => void
}

function useViewerClient({ session, expire }: Props) {
  const active = useRef(true)
  useLayoutEffect(() => () => { active.current = false }, [])
  return useMemo(() => viewer(transport(session.origin, session.token, () => {
    if (active.current) expire()
  })), [session])
}

export function Browser(props: Props) {
  const { session, message, signOut } = props
  const client = useViewerClient(props)
  const nav = useNavigation()
  const [contrast, setContrast] = useState(session.user.profile.theme_id === 'high-contrast')
  const style = contrast ? 'browse contrast' : 'browse'
  return <ArtworkProvider load={client.image} catalog={client.catalog}>
    {nav.playing ? <Video key={nav.playing.id} selection={nav.playing} api={client.media} close={nav.back}
      next={nav.next} finish={nav.finish} contrast={contrast} /> :
      nav.editor ? <main class={style}><Editing viewer={client} nav={nav} action={nav.editor} /></main> :
      <main class={style}>
        <nav data-row="nav">
          <img src="logo.svg" alt="Mariner" />
          {nav.parent && <button onClick={nav.back}><Icon name="back" />{s.back}</button>}
          {tabs.map(tab => <button key={tab} onClick={() => { nav.select(tab) }}
            aria-current={nav.tab === tab ? 'page' : undefined}><Icon name={tab} />{s[tab]}</button>)}
          <button id="viewer" aria-expanded={nav.account} onClick={() => { nav.setAccount(!nav.account) }}>
            <Icon name="profile" />{session.user.profile.display_name || session.user.username}
          </button>
        </nav>
        {message && <p role="alert">{message}</p>}
        {nav.account && <Account nav={nav} viewer={client} origin={session.origin}
          contrast={contrast} toggle={() => { setContrast(!contrast) }} signOut={signOut} />}
        <Page key={JSON.stringify(nav.current.route)} nav={nav} viewer={client} />
      </main>}
  </ArtworkProvider>
}
