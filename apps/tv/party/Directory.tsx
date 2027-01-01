import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Parties } from '../api/party.ts'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'
import { Icon } from '../Icon.tsx'
import { focusControl } from '../remote.ts'
import { together } from '../together.ts'
import { Picker, type Sources } from './Picker.tsx'
import { feedback, supported, unsupported } from './feedback.ts'
import type { Card } from '../browse/cards.ts'
import { Artwork } from '../Artwork.tsx'
import { Rooms } from './Rooms.tsx'
import { copy } from './copy.ts'

type List = Awaited<ReturnType<Parties['list']>>

function useDirectory(api: Parties, paused: boolean) {
  const [rooms, show] = useState<List>()
  const [error, fail] = useState('')
  const [attempt, retry] = useState(0)
  useLayoutEffect(() => {
    if (paused) return
    let active = true
    let timer: number | undefined
    if (!supported()) { fail(unsupported()); return }
    function refresh() {
      if (document.hidden) return
      void api.list().then(rows => {
        if (!active) return
        fail('')
        show(rows)
        timer = window.setTimeout(refresh, 15000)
      }, (cause: unknown) => { if (active) fail(feedback(cause, 'list')) })
    }
    const resume = () => { if (!document.hidden) retry(value => value + 1) }
    document.addEventListener('visibilitychange', resume)
    refresh()
    return () => {
      active = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [api, attempt, paused])
  return { rooms, error, refresh: () => { retry(attempt + 1) } }
}

interface DirectoryProps extends Sources {
  item: Card | undefined; close: () => void; contrast: boolean; cancel: () => void
  api: Parties; viewer: string; enter: (request: ReturnType<Parties['join']>) => void; busy: boolean; message: string
}

function DirectoryStatus({ error, matches }: { error: string; matches: List | undefined }) {
  if (error) return <p class="room-empty" role="alert">{error}</p>
  if (!matches) return <div class="room-empty" role="status">{s.loading}</div>
  if (matches.length) return null
  return <section class="room-empty">
    <Icon name="party" />
    <div><h2>{labels().empty}</h2><p>{copy().first} {copy().invite}</p></div>
  </section>
}

function Banner({ item }: Pick<DirectoryProps, 'item'>) {
  return <>
    <img class="cinema" src="cinema.svg" alt="" />
    <div class="party-brand"><img src="logo.svg" alt="" /> Mariner</div>
    <h1>{together()}</h1>
    {item ? <div class="party-target">
      <Artwork art={item} class="room-cover" />
      <bdi>{item.title}</bdi>
    </div> : <p>{copy().intro}</p>}
  </>
}

function useDirectoryFocus(picking: boolean, busy: boolean, rooms: List | undefined, error: string) {
  const placed = useRef(false)
  useLayoutEffect(() => {
    if (picking || busy) { placed.current = false; return }
    if ((placed.current || !error) && document.activeElement?.matches('.party button:enabled')) return
    placed.current = !error
    focusControl(document.querySelector<HTMLButtonElement>('.party button:enabled'))
  }, [rooms, error, picking, busy])
}

function Notice({ busy, message, action }: Pick<DirectoryProps, 'busy' | 'message'> & { action: string }) {
  if (busy) return <p class="party-notice" role="status">{action}</p>
  return message ? <p class="party-notice" role="alert">{message}</p> : null
}

export function Directory(props: DirectoryProps) {
  const { api, item, close, enter, contrast, busy, message } = props
  const [picking, pick] = useState(false)
  const { rooms, error, refresh } = useDirectory(api, busy || picking)
  const disabled = busy || !!error
  const matches = item ? rooms?.filter(room => room.item_id === item.id) : rooms
  const l = labels()
  useDirectoryFocus(picking, busy, rooms, error)
  const [action, setAction] = useState('')
  const create = (id: string) => {
    if (disabled) return
    setAction(copy().creating)
    enter(api.create(id))
  }
  const join = (id: string) => { setAction(copy().joining); enter(api.join(id, props.viewer)) }
  const style = contrast ? 'browse party contrast' : 'browse party'
  const status = <Notice busy={busy} message={message} action={action} />
  if (picking) return <main class={`${style} picking`}>
    {status}
    <Picker catalog={props.catalog} discovery={props.discovery} create={create} busy={busy}
      cancel={props.cancel} close={() => { pick(false) }} />
  </main>
  return <main class={`${style} directory`}>
    <header class="party-banner">
      <Banner item={item} />
      <div data-row="create">
        <button class="party-primary" disabled={disabled}
          onClick={() => { if (item) create(item.id); else pick(true) }}><Icon name="add" />{l.create}</button>
        <button onClick={refresh}><Icon name="refresh" />{error ? s.retry : s.refresh}</button>
        <button onClick={close}><Icon name="back" />{s.back}</button>
      </div>
    </header>
    {status}
    <DirectoryStatus error={error} matches={matches} />
    {!!matches?.length && <Rooms rooms={matches} join={join} disabled={disabled} />}
  </main>
}
