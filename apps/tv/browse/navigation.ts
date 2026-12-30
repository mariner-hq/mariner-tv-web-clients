import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { FocusTarget } from '../../../packages/navigation/index.ts'
import type { Selection } from '../player/Player.tsx'
import type { FinishTarget } from '../api/preferences.ts'
import { focusControl, listenRemote } from '../remote.ts'
import type { Card, Target } from './cards.ts'
import { currentFocus } from './focus.ts'
import type { Route, Tab } from './pages.ts'

interface Frame {
  route: Route
  previous?: Frame | undefined
  focus?: FocusTarget | undefined
  preview?: string | undefined
}

export type Edit =
  | { kind: 'collection'; id?: string; item?: { kind: 'item' | 'show'; id: string; title: string } }
  | { kind: 'playlist'; id?: string }
  | { kind: 'delete'; target: Target }
  | { kind: 'remove'; target: Target; collection: Target }

function root(kind: Tab): Frame {
  return { route: { destination: { kind }, offset: 0, term: '' } }
}

function destination({ kind, id, title }: Target, previous: Frame | undefined): Frame {
  return { route: { destination: { kind, id, title }, offset: 0, term: '' }, previous }
}

function useHistory() {
  const [tab, setTab] = useState<Tab>('home')
  const [current, visit] = useState(() => root('home'))
  const history = useRef(new Map<Tab, Frame>())
  const last = useRef<FocusTarget>()
  const { previous } = current
  useLayoutEffect(() => { last.current = current.focus }, [current.route])
  const track = () => { last.current = currentFocus() }
  function remember() {
    const focus = currentFocus() ?? last.current ?? current.focus
    const preview = document.querySelector<HTMLElement>('[data-row=spotlight]')?.dataset.preview
    return { ...current, focus, preview }
  }
  function select(kind: Tab) {
    if (kind !== tab) history.current.set(tab, remember())
    setTab(kind)
    visit(history.current.get(kind) ?? root(kind))
    history.current.delete(kind)
  }
  function pop() {
    if (previous) visit(previous)
    else if (tab !== 'home') select('home')
    else if (document.activeElement?.closest('article') && currentFocus()?.row !== 'spotlight') {
      focusControl(document.querySelector<HTMLElement>('nav [aria-current=page]'))
    }
    else return false
    return true
  }
  function home() {
    if (tab !== 'home') history.current.set(tab, current)
    history.current.delete('home')
    setTab('home')
    visit(root('home'))
  }
  const parent = previous?.route.destination
  return { tab, current, parent, select, pop, home, track, save: () => { visit(remember()) },
    replace: (route: Route) => { visit({ route, previous }) },
    open: (target: Target) => { visit(destination(target, remember())) },
    edited: (target: Target, replace: boolean) => { visit(destination(target, replace ? previous : current)) },
  }
}

export function useNavigation() {
  const history = useHistory()
  const [account, setAccount] = useState(false)
  const [playing, play] = useState<Selection>()
  const [party, enter] = useState<{ item?: Card }>()
  const [editor, edit] = useState<Edit>()
  const busy = useRef(false)
  function back() {
    if (busy.current) return true
    if (party) enter(undefined)
    else if (playing) play(undefined)
    else if (editor) edit(undefined)
    else if (account) {
      setAccount(false)
      focusControl(document.querySelector<HTMLElement>('#viewer'))
    } else return history.pop()
    return true
  }
  useLayoutEffect(() => listenRemote(back))
  function done(id: string, title: string) {
    edit(undefined)
    if (editor?.kind === 'collection' || editor?.kind === 'playlist') {
      history.edited({ id, title, kind: editor.kind }, !!editor.id)
    } else history.pop()
  }
  function next(selection: Selection) {
    if (history.current.route.destination.kind === 'item') {
      history.replace({ destination: { kind: 'item', id: selection.id, title: selection.title }, offset: 0, term: '' })
    }
    play(selection)
  }
  function finish(target: FinishTarget) {
    if (target === 'home') history.home()
    if (target === 'details' && playing && history.current.route.destination.kind !== 'item') {
      history.open({ kind: 'item', id: playing.id, title: playing.title })
    }
    play(undefined)
  }
  return { ...history, back, playing, next, finish, editor, account, setAccount, done, busy,
    party, together: (request: { item?: Card }) => { history.save(); enter(request) },
    open: (target: Target) => { setAccount(false); history.open(target) },
    select: (tab: Tab) => { setAccount(false); history.select(tab) },
    launch: (selection: Selection) => { history.save(); play(selection) },
    manage: (action: Edit) => { history.save(); edit(action) },
  }
}

export type Navigation = ReturnType<typeof useNavigation>
