import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { FocusTarget } from '../../../packages/navigation/index.ts'
import { ArtworkProvider } from '../Artwork.tsx'
import { catalog } from '../api/catalog.ts'
import { playback } from '../api/playback.ts'
import { Player, type Selection } from '../player/Player.tsx'
import type { Session } from '../api/session.ts'
import { transport } from '../api/transport.ts'
import { focusControl, listenRemote } from '../remote.ts'
import { strings as s } from '../strings.ts'
import type { Target } from './cards.ts'
import { currentFocus } from './focus.ts'
import { Page } from './Page.tsx'
import { tabs, type Route, type Tab } from './pages.ts'

interface Props {
  session: Session
  message: string
  signOut: () => void
  expire: () => void
}

interface Frame {
  route: Route
  focus?: FocusTarget | undefined
}

function frame(kind: Tab): Frame {
  return { route: { destination: { kind }, offset: 0, term: '' } }
}

function useNavigation() {
  const [stack, setStack] = useState<Frame[]>([frame('home')])
  const [account, setAccount] = useState(false)
  const [playing, play] = useState<Selection>()
  const current = stack[stack.length - 1] ?? frame('home')
  const parents = stack.slice(0, -1)
  function back() {
    if (playing) play(undefined)
    else if (account) {
      setAccount(false)
      focusControl(document.querySelector<HTMLElement>('#viewer'))
    } else if (parents.length) setStack(parents)
    else if (current.route.destination.kind !== 'home') setStack([frame('home')])
    else return false
    return true
  }
  useLayoutEffect(() => listenRemote(back))
  useLayoutEffect(() => {
    if (account) focusControl(document.querySelector<HTMLElement>('[data-row=account] button'))
  }, [account])
  const open = (destination: Target) => {
    setAccount(false)
    const saved = { ...current, focus: currentFocus() }
    const { id, kind, title } = destination
    setStack([...parents, saved, { route: { destination: { id, kind, title }, term: '', offset: 0 } }])
  }
  const select = (kind: Tab) => {
    setAccount(false)
    setStack([frame(kind)])
  }
  const replace = (route: Route) => { setStack([...parents, { route }]) }
  const launch = (selection: Selection) => {
    setStack([...parents, { ...current, focus: currentFocus() }])
    play(selection)
  }
  return { current, tab: stack[0]?.route.destination.kind, back, open, select, replace, playing, launch, play,
    nested: !!parents.length, account, setAccount }
}

function useViewerClient({ session, expire }: Props) {
  const active = useRef(true)
  useLayoutEffect(() => () => { active.current = false }, [])
  return useMemo(() => {
    const client = transport(session.origin, session.token, () => {
      if (active.current) expire()
    })
    return { api: catalog(client), image: client.image, media: playback(client) }
  }, [session])
}

export function Browser(props: Props) {
  const { session, message, signOut } = props
  const { api, image, media } = useViewerClient(props)
  const nav = useNavigation()
  const [contrast, setContrast] = useState(session.user.profile.theme_id === 'high-contrast')
  const { route, focus } = nav.current
  return <ArtworkProvider load={image}>
    {nav.playing ? <Player key={nav.playing.id} selection={nav.playing} api={media} close={nav.back}
      next={nav.play} contrast={contrast} /> :
    <main class={contrast ? 'browse contrast' : 'browse'}>
      <nav data-row="nav">
        <img src="logo.svg" alt="Mariner" />
        {nav.nested && <button onClick={nav.back}>{s.back}</button>}
        {tabs.map(tab => <button key={tab} onClick={() => { nav.select(tab) }}
          aria-current={nav.tab === tab ? 'page' : undefined}>{s[tab]}</button>)}
        <button id="viewer" aria-expanded={nav.account} onClick={() => { nav.setAccount(!nav.account) }}>
          {session.user.profile.display_name || session.user.username}
        </button>
      </nav>
      {message && <p role="alert">{message}</p>}
      {nav.account && <div data-row="account">
        <button onClick={() => { setContrast(!contrast) }}>{contrast ? s.dark : s.contrast}</button>
        <button onClick={signOut}>{s.signOut}</button>
        <small>{session.origin}</small>
      </div>}
      <Page key={JSON.stringify(route)} route={route} previous={focus} api={api} open={nav.open}
        media={media} launch={nav.launch} replace={nav.replace} />
    </main>}
  </ArtworkProvider>
}
