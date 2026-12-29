import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Parties, Room } from '../api/party.ts'
import { Drawer } from '../player/Drawer.tsx'
import { remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'
import { social } from './social.ts'
import { Reaction, reactions } from './ChatReaction.tsx'
import { Icon } from '../Icon.tsx'

interface Props {
  api: Parties
  room: Room
  viewer: string
  pin: (value: boolean) => void
  offline: boolean
}

type Message = Room['recent_chat'][number]

function MessageBody({ entry }: { entry: Message }) {
  return entry.kind === 'reaction' ? <Reaction body={entry.body} /> : <bdi>{entry.body}</bdi>
}

function Notice({ entry, count }: { entry: Message; count: number }) {
  const [shown, show] = useState(true)
  useLayoutEffect(() => {
    const timer = window.setTimeout(() => { show(false) }, 3500)
    return () => { window.clearTimeout(timer) }
  }, [])
  if (!shown) return null
  return <div role="status" class="chat-notice">
    <Icon name="chat" />{count}
    <bdi>{entry.display_name}</bdi>
    {entry.kind === 'reaction' && <MessageBody entry={entry} />}
  </div>
}

function History({ entries, viewer }: { entries: Room['recent_chat']; viewer: string }) {
  const log = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  function latest() {
    const node = log.current
    if (node) node.scrollTop = node.scrollHeight
    follow.current = true
  }
  useLayoutEffect(() => {
    if (follow.current) latest()
  }, [entries])
  function scroll(event: KeyboardEvent) {
    const node = log.current
    const code = remoteCode(event)
    if (!node || ![38, 40].includes(code)) return
    const before = node.scrollTop
    node.scrollTop += node.clientHeight * (code === 38 ? -.8 : .8)
    if (node.scrollTop !== before) event.preventDefault()
  }
  return <>
    <div role="log" aria-label={social().history} class="party-log" ref={log} onScroll={event => {
      const node = event.currentTarget
      follow.current = node.scrollHeight - node.clientHeight - node.scrollTop < 2
    }}>
      {!entries.length && <span>{s.empty}</span>}
      {entries.map(entry => <p key={entry.id} data-own={entry.user_id === viewer}>
        <strong><bdi>{entry.display_name}</bdi></strong> <MessageBody entry={entry} />
      </p>)}
    </div>
    {!!entries.length && <div data-row="history">
      <button onKeyDown={scroll} onClick={latest}><Icon name="chevronDown" />{social().latest}</button>
    </div>}
  </>
}

function useSender({ api, room, offline }: Props) {
  const [text, edit] = useState('')
  const [failed, fail] = useState(false)
  const [busy, wait] = useState(false)
  const last = useRef(-Infinity)
  const length = Array.from(text.trim()).length
  const blocked = offline || busy
  const invalid = !length || length > 500
  async function send(emoji?: string) {
    if (blocked || (!emoji && invalid)) return
    if (emoji && performance.now() - last.current < 1000) return
    wait(true)
    fail(false)
    try {
      await api.chat(room.id, emoji ?? text.trim(), emoji ? 'reaction' : 'text')
      if (emoji) last.current = performance.now()
      else edit('')
    } catch { fail(true) } finally { wait(false) }
  }
  return { send, busy, blocked, failed, text, length, invalid, edit, offline }
}

function Composer({ send, busy, blocked, failed, text, length, invalid, edit, offline }: ReturnType<typeof useSender>) {
  const [reaction, highlight] = useState<string>()
  const l = labels()
  return <>
    <form onSubmit={event => { event.preventDefault(); void send() }}>
      <div data-row="message"><input aria-label={l.chat} dir="auto" value={text} readOnly={busy}
        placeholder={l.chat} onInput={event => { edit(event.currentTarget.value) }} /></div>
      <div data-row="send">
        <button aria-disabled={blocked || invalid}><Icon name="chevronRight" />{busy ? s.working : l.send}</button>
        <span dir="ltr" role={length > 500 ? 'alert' : undefined}>{length}/500</span>
      </div>
    </form>
    <div role="group" aria-label={social().react}>
      <div class="reaction-name">{reaction ?? social().react}</div>
      {[0, 5].map(start => <div data-row="reactions" key={start}>
        {reactions.slice(start, start + 5).map((emoji, i) => <button key={emoji} aria-disabled={blocked}
          aria-label={social().names[start + i]} onFocus={() => { highlight(social().names[start + i]) }}
          onBlur={() => { highlight(undefined) }} onClick={() => { void send(emoji) }}><Reaction body={emoji} /></button>)}
      </div>)}
    </div>
    {offline && <p role="status">{l.reconnect}</p>}
    {failed && <p role="alert">{s.changeFailed}</p>}
  </>
}

export function Chat(props: Props) {
  const l = labels()
  const entries = props.room.recent_chat
  const [read, mark] = useState<number>()
  const sender = useSender(props)
  const [open, show] = useState(false)
  const latest = entries[entries.length - 1]
  const newest = latest?.id
  const initial = useRef(newest)
  useLayoutEffect(() => {
    if (open) mark(newest)
  }, [open, newest])
  const visibility = useCallback((value: boolean) => {
    show(value)
    props.pin(value)
  }, [props.pin])
  const count = entries.filter(entry => entry.user_id !== props.viewer && (read === undefined || entry.id > read)).length
  const history = useMemo(() => <History entries={entries} viewer={props.viewer} />, [entries, props.viewer])
  return <>
    <Drawer icon="chat" title={l.chat} label={l.chat} pin={visibility}
      description={count ? String(count) : ''}>{() => <>
      {history}
      <Composer {...sender} />
    </>}</Drawer>
    {!open && latest && latest.user_id !== props.viewer && newest !== initial.current && count > 0 &&
      <Notice key={newest} entry={latest} count={count} />}
  </>
}
