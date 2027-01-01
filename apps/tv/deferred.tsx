import { useLayoutEffect, useState } from 'preact/hooks'
import { PlayerLoader } from './PlayerLoader.tsx'
import type { Player } from './player/Player.tsx'
import type * as Theater from './player/shared.ts'
import type { Editor } from './browse/Editor.tsx'
import type { Account } from './account/Account.tsx'
import type { Pairing } from './Pairing.tsx'
import type { Party } from './party/Party.tsx'
import type { Discover } from './discovery/Discover.tsx'
import type { MediaInfo } from './browse/MediaInfo.tsx'
import type { SignIn } from './SignIn.tsx'
import { listenRemote } from './remote.ts'
import { strings as s } from './strings.ts'

interface Screens {
  SignIn: typeof SignIn
  MediaInfo: typeof MediaInfo
  Discover: typeof Discover
  Pairing: typeof Pairing
  Party: typeof Party
  Account: typeof Account
  Player: typeof Player
  Editor: typeof Editor
}

type Host = Window & { [K in keyof Screens as `Mariner${K}`]?: Pick<Screens, K> } & {
  MarinerTheater?: typeof Theater
}

const host: Host = window
const loaded = {
  Theater: () => host.MarinerTheater?.Captions,
  SignIn: () => host.MarinerSignIn?.SignIn,
  MediaInfo: () => host.MarinerMediaInfo?.MediaInfo,
  Discover: () => host.MarinerDiscover?.Discover,
  Pairing: () => host.MarinerPairing?.Pairing,
  Party: () => host.MarinerParty?.Party,
  Account: () => host.MarinerAccount?.Account,
  Player: () => host.MarinerPlayer?.Player,
  Editor: () => host.MarinerEditor?.Editor,
}

const pending = new Map<keyof typeof loaded, Promise<void>>()
const sheets = new Map<string, Promise<void>>()

function stylesheet(screen: keyof Screens) {
  if (screen === 'MediaInfo' || screen === 'Pairing' || screen === 'SignIn') return
  const name = screen === 'Player' || screen === 'Party' ? 'Theater' : screen
  const existing = sheets.get(name)
  if (existing) return existing
  const result = new Promise<void>((resolve, reject) => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = `${name}.css`
    link.onload = () => { resolve() }
    link.onerror = () => {
      link.remove()
      sheets.delete(name)
      reject(Error('Styles unavailable'))
    }
    document.head.insertBefore(link, document.head.querySelector('link[href="style.css"]'))
  })
  sheets.set(name, result)
  return result
}

function load(name: keyof typeof loaded) {
  if (loaded[name]()) return
  const existing = pending.get(name)
  if (existing) return existing
  const result = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `${name}.js`
    function finish() {
      script.remove()
      pending.delete(name)
      if (loaded[name]()) resolve()
      else reject(Error('Screen unavailable'))
    }
    script.onload = script.onerror = finish
    document.head.appendChild(script)
  })
  pending.set(name, result)
  return result
}

const ready = new Set<keyof Screens>()

async function screenScript(name: keyof Screens) {
  if (name === 'Party' || name === 'Player') await load('Theater')
  await load(name)
}

function useScreen(name: keyof Screens) {
  const [attempt, retry] = useState(0)
  const [status, set] = useState<'loading' | 'failed' | 'ready'>('loading')
  useLayoutEffect(() => {
    if (ready.has(name)) return
    let active = true
    set('loading')
    void Promise.all([stylesheet(name), screenScript(name)]).then(() => {
      ready.add(name)
      if (active) set('ready')
    }, () => { if (active) set('failed') })
    return () => { active = false }
  }, [name, attempt])
  useLayoutEffect(() => {
    if (status === 'failed') document.querySelector<HTMLButtonElement>('[data-row=retry] button')?.focus()
  }, [status])
  if (ready.has(name)) return null
  return status === 'failed' ? <section><p role="alert">{s.failed}</p>
    <div data-row="retry"><button onClick={() => { retry(attempt + 1) }}>{s.retry}</button></div>
  </section> : name === 'Player' || name === 'Party' ? <PlayerLoader /> : <p role="status">{s.loading}</p>
}

export function Video(props: Parameters<typeof Player>[0]) {
  const waiting = useScreen('Player')
  const Screen = !waiting && loaded.Player()
  return Screen ? <Screen {...props} /> : <main class="browse">{waiting}</main>
}

export function Welcome(props: Parameters<typeof SignIn>[0]) {
  const waiting = useScreen('SignIn')
  const Screen = !waiting && loaded.SignIn()
  useLayoutEffect(() => Screen ? undefined : listenRemote(() => false), [Screen])
  return Screen ? <Screen {...props} /> : <main class="welcome">{waiting}</main>
}

export function Source(props: Parameters<typeof MediaInfo>[0]) {
  const waiting = useScreen('MediaInfo')
  const Screen = !waiting && loaded.MediaInfo()
  return Screen ? <Screen {...props} /> : waiting
}

export function Connect(props: Parameters<typeof Pairing>[0]) {
  const waiting = useScreen('Pairing')
  const Screen = !waiting && loaded.Pairing()
  return Screen ? <Screen {...props} /> : waiting
}

export function Discovery(props: Parameters<typeof Discover>[0] & { initial: boolean }) {
  const waiting = useScreen('Discover')
  const Screen = !waiting && loaded.Discover()
  useLayoutEffect(() => {
    if (Screen && props.initial && !document.querySelector('[role=dialog]')) {
      document.querySelector<HTMLInputElement>('[data-key=query]')?.focus()
    }
  }, [Screen])
  return Screen ? <Screen {...props} /> : waiting
}

export function Together(props: Parameters<typeof Party>[0]) {
  const waiting = useScreen('Party')
  const Screen = !waiting && loaded.Party()
  return Screen ? <Screen {...props} /> : <main class="browse">{waiting}</main>
}

export function Editing(props: Parameters<typeof Editor>[0]) {
  const waiting = useScreen('Editor')
  const Screen = !waiting && loaded.Editor()
  return Screen ? <Screen {...props} /> : waiting
}

export function Profile(props: Parameters<typeof Account>[0]) {
  const waiting = useScreen('Account')
  const Screen = !waiting && loaded.Account()
  useLayoutEffect(() => {
    if (Screen) document.querySelector<HTMLButtonElement>('[data-row=account] button')?.focus()
  }, [Screen])
  return Screen ? <Screen {...props} /> : <div class="account" role="dialog">{waiting}</div>
}
