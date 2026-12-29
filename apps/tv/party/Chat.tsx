import { useCallback, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Parties, Room } from '../api/party.ts'
import { Drawer } from '../player/Drawer.tsx'
import { remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'
import { social } from './social.ts'

interface Props {
  api: Parties
  room: Room
  pin: (value: boolean) => void
  offline: boolean
}

const reactions = ['❤️', '🔥', '😂', '👍', '😮', '😢', '😍', '🙏', '🎉', '😅']

function History({ entries }: { entries: Room['recent_chat'] }) {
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
      {entries.map(entry => <p key={entry.id}>
        <bdi>{entry.display_name}</bdi> <span dir="auto" class={entry.kind === 'reaction' ? 'emoji' : ''}>{entry.body}</span>
      </p>)}
    </div>
    {!!entries.length && <div data-row="history">
      <button onKeyDown={scroll} onClick={latest}>{social().latest} ↑ ↓</button>
    </div>}
  </>
}

function Composer({ api, room, offline, draft }: Props & { draft: { current: string } }) {
  const [text, edit] = useState(draft.current)
  const [failed, fail] = useState(false)
  const [busy, wait] = useState(false)
  const [reaction, highlight] = useState<string>()
  const last = useRef(-Infinity)
  const l = labels()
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
      else edit(draft.current = '')
    } catch { fail(true) } finally { wait(false) }
  }
  return <>
    <form onSubmit={event => { event.preventDefault(); void send() }}>
      <div data-row="message"><input aria-label={l.chat} dir="auto" value={text} readOnly={busy}
        onInput={event => { edit(draft.current = event.currentTarget.value) }} /></div>
      <div data-row="send">
        <button aria-disabled={blocked || invalid}>{busy ? s.working : l.send}</button>
        <span dir="ltr" role={length > 500 ? 'alert' : undefined}>{length}/500</span>
      </div>
    </form>
    <div role="group" aria-label={social().react}>
      <div class="reaction-name">{reaction ?? social().react}</div>
      {[0, 5].map(start => <div data-row="reactions" key={start}>
        {reactions.slice(start, start + 5).map((emoji, i) => <button key={emoji} aria-disabled={blocked}
          aria-label={social().names[start + i]} onFocus={() => { highlight(social().names[start + i]) }}
          onBlur={() => { highlight(undefined) }} onClick={() => { void send(emoji) }}>{emoji}</button>)}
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
  const draft = useRef('')
  const [open, show] = useState(false)
  const newest = entries[entries.length - 1]?.id
  useLayoutEffect(() => {
    if (open) mark(newest)
  }, [open, newest])
  const visibility = useCallback((value: boolean) => {
    show(value)
    props.pin(value)
  }, [props.pin])
  const count = entries.filter(entry => read === undefined || entry.id > read).length
  return <Drawer icon="playlist" title={l.chat} label={l.chat} pin={visibility}
    description={count ? String(count) : ''}>{() => <>
      <History entries={entries} />
      <Composer {...props} draft={draft} />
    </>}</Drawer>
}
