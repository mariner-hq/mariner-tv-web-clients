import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Parties, Room } from '../api/party.ts'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'
import { Icon } from '../Icon.tsx'
import { focusControl } from '../remote.ts'
import { together } from './title.ts'
import { Picker, type Sources } from './Picker.tsx'
import { feedback, supported, unsupported } from './feedback.ts'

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
      }, (cause: unknown) => { if (active) fail(feedback(cause, true)) })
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
  item: string | undefined; close: () => void; contrast: boolean; cancel: () => void
  api: Parties; enter: (request: Promise<Room>) => void; busy: boolean; message: string
}

function DirectoryStatus({ error, matches }: { error: string; matches: List | undefined }) {
  if (error) return <p role="alert">{error}</p>
  if (!matches) return <p>{s.loading}</p>
  return matches.length ? null : <p>{labels().empty}</p>
}

function Notice({ busy, message }: Pick<DirectoryProps, 'busy' | 'message'>) {
  if (busy) return <p class="party-notice" role="status">{s.working}</p>
  return message ? <p class="party-notice" role="alert">{message}</p> : null
}

function useDirectoryFocus(picking: boolean, busy: boolean, rooms: List | undefined, error: string) {
  const placed = useRef(false)
  useLayoutEffect(() => {
    if (picking || busy) { placed.current = false; return }
    if (placed.current && document.activeElement?.matches('.party button:enabled')) return
    placed.current = !!rooms && !error
    focusControl(document.querySelector<HTMLButtonElement>('.party button:enabled'))
  }, [rooms, error, picking, busy])
}

export function Directory(props: DirectoryProps) {
  const { api, item, close, enter, contrast, busy, message } = props
  const [picking, pick] = useState(false)
  const { rooms, error, refresh } = useDirectory(api, picking || busy)
  const matches = rooms?.filter(room => !item || room.item_id === item)
  const l = labels()
  useDirectoryFocus(picking, busy, rooms, error)
  const create = (id: string) => { if (!busy) enter(api.create(id)) }
  const status = <Notice busy={busy} message={message} />
  const style = contrast ? 'browse party contrast' : 'browse party'
  if (picking) return <main class={style}>
    {status}
    <Picker catalog={props.catalog} discovery={props.discovery} create={create} cancel={props.cancel} close={() => { pick(false) }} />
  </main>
  return <main class={style}>
    <h1>{together()}</h1>
    {status}
    <div data-row="create"><button disabled={!rooms || !!error || busy}
      onClick={() => { if (item) create(item); else pick(true) }}><Icon name="add" /> {l.create}</button></div>
    {matches?.map(room => <div data-row="join" key={room.id}>
      <button disabled={!!error || busy} onClick={() => { enter(api.join(room.id)) }}>
        <strong>{l.join}</strong>
        <span><bdi>{room.item_title}</bdi><small><bdi>{room.created_by_name}</bdi></small></span>
        <em>{room.state === 'live' ? l.live : l.lobby}</em>
        <Icon name="profile" /> {room.seat_count}
      </button>
    </div>)}
    <DirectoryStatus error={error} matches={matches} />
    <div data-row="manage">
      <button onClick={refresh}>{error ? s.retry : s.refresh}</button>
      <button onClick={close}>{s.back}</button>
    </div>
  </main>
}
