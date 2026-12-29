import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { FocusTarget } from '../../../packages/navigation/index.ts'
import type { Selection } from '../player/Player.tsx'
import { focusControl, listenRemote } from '../remote.ts'
import type { Target } from './cards.ts'
import { currentFocus } from './focus.ts'
import type { Route, Tab } from './pages.ts'

interface Frame {
  route: Route
  focus?: FocusTarget | undefined
}

export type Edit =
  | { kind: 'collection'; id?: string; item?: { kind: 'item' | 'show'; id: string; title: string } }
  | { kind: 'playlist'; id?: string }
  | { kind: 'delete'; target: Target }
  | { kind: 'remove'; target: Target; collection: Target }

function root(kind: Tab): Frame {
  return { route: { destination: { kind }, offset: 0, term: '' } }
}

function destination({ kind, id, title }: Target): Frame {
  return { route: { destination: { kind, id, title }, offset: 0, term: '' } }
}

function useHistory() {
  const [tab, setTab] = useState<Tab>('home')
  const [stack, setStack] = useState<Frame[]>([root('home')])
  const history = useRef(new Map<Tab, Frame[]>())
  const last = useRef<FocusTarget>()
  const current = stack[stack.length - 1] ?? root(tab)
  const parents = stack.slice(0, -1)
  useLayoutEffect(() => { last.current = current.focus }, [current.route])
  const track = () => { last.current = currentFocus() }
  const remember = () => [...parents, { ...current, focus: currentFocus() ?? last.current ?? current.focus }]
  function select(kind: Tab) {
    history.current.set(tab, remember())
    setTab(kind)
    setStack(kind === tab ? [root(kind)] : history.current.get(kind) ?? [root(kind)])
  }
  function pop() {
    if (parents.length) setStack(parents)
    else if (tab !== 'home') select('home')
    else return false
    return true
  }
  const parent = parents[parents.length - 1]?.route.destination
  return { tab, current, parent, select, pop, track, save: () => { setStack(remember()) },
    replace: (route: Route) => { setStack([...parents, { route }]) },
    open: (target: Target) => { setStack([...remember(), destination(target)]) },
    edited: (target: Target, replace: boolean) => { setStack([...(replace ? parents : stack), destination(target)]) },
  }
}

export function useNavigation() {
  const history = useHistory()
  const [account, setAccount] = useState(false)
  const [playing, play] = useState<Selection>()
  const [editor, edit] = useState<Edit>()
  const busy = useRef(false)
  function back() {
    if (busy.current) return true
    if (playing) play(undefined)
    else if (editor) edit(undefined)
    else if (account) {
      setAccount(false)
      focusControl(document.querySelector<HTMLElement>('#viewer'))
    } else return history.pop()
    return true
  }
  useLayoutEffect(() => listenRemote(back))
  useLayoutEffect(() => {
    if (account) focusControl(document.querySelector<HTMLElement>('[data-row=account] button'))
  }, [account])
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
  return { ...history, back, playing, next, editor, account, setAccount, done, busy,
    open: (target: Target) => { setAccount(false); history.open(target) },
    select: (tab: Tab) => { setAccount(false); history.select(tab) },
    launch: (selection: Selection) => { history.save(); play(selection) },
    manage: (action: Edit) => { history.save(); edit(action) },
  }
}

export type Navigation = ReturnType<typeof useNavigation>
