import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { clock } from '../../../packages/playback/index.ts'
import type { Control, Parties, Room, Timeline } from '../api/party.ts'
import type { Playback } from '../api/playback.ts'
import { Drawer } from '../player/Drawer.tsx'
import { Transport } from '../player/Transport.tsx'
import { Captions } from '../player/Captions.tsx'
import { labels as controlsText } from '../player/strings.ts'
import { attachParty } from '../player/hls.ts'
import { mediaKeys, remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'

interface Props {
  api: Parties
  media: Playback
  room: Room
  timeline: Timeline
  offline: boolean
  close: () => void
  contrast: boolean
}

function useStream({ media, timeline, room, offline }: Props) {
  const [video, bind] = useState<HTMLVideoElement | null>(null)
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const session = timeline.session
  const anchor = session?.session_start_seconds ?? 0
  const received = useMemo(() => performance.now(), [timeline])
  const position = () => timeline.position_seconds + (timeline.playing ? (performance.now() - received) / 1000 : 0)
  useLayoutEffect(() => {
    if (!session || !video) return
    fail(false)
    return attachParty(media, video, {
      session_id: session.session_id, start_seconds: anchor, duration_seconds: room.duration_seconds,
      master_playlist_url: `/api/v1/hls/${session.session_id}/master.m3u8`,
    }, Math.max(0, position() - anchor), () => { fail(true) })
  }, [media, video, session?.session_id, anchor, attempt])
  useLayoutEffect(() => {
    if (!video) return
    let active = true
    const sync = () => {
      if (document.hidden || offline || failed) {
        video.pause()
        return
      }
      if (!video.readyState) return
      const target = Math.max(0, position() - anchor)
      if (Math.abs(video.currentTime - target) > (timeline.playing ? 2.5 : 0.05)) video.currentTime = target
      if (!timeline.playing) video.pause()
      else if (video.paused && !video.ended) void video.play().catch(() => { if (active) fail(true) })
    }
    sync()
    video.addEventListener('canplay', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      active = false
      video.removeEventListener('canplay', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [video, timeline, failed, offline])
  return { video, anchor, bind, failed, position, retry: () => { retry(attempt + 1) } }
}

function useRemote(props: Props, position: () => number, pinned: boolean) {
  const [failed, fail] = useState(false)
  const [hidden, hide] = useState(false)
  const [activity, wake] = useState(0)
  const reveal = () => { hide(false); wake(Date.now()) }
  const { api, room, timeline, close } = props
  function send(body: Control) {
    fail(false)
    void api.control(room.id, body).catch(() => { fail(true) })
  }
  const toggle = () => { send({ action: timeline.playing ? 'pause' : 'play' }) }
  const seek = (delta: number) => {
    send({ action: 'seek', position: Math.max(0, Math.min(room.duration_seconds, position() + delta)) })
  }
  useLayoutEffect(() => mediaKeys(window), [])
  useLayoutEffect(() => {
    if (pinned || failed || !timeline.playing) {
      hide(false)
      return
    }
    const timer = window.setTimeout(() => { hide(true) }, 3500)
    return () => { window.clearTimeout(timer) }
  }, [pinned, failed, activity, timeline.playing])
  useLayoutEffect(() => {
    const actions = new Map<number, () => void>([
      [415, () => { send({ action: 'play' }) }], [19, () => { send({ action: 'pause' }) }],
      [10252, toggle], [32, toggle], [413, close], [412, () => { seek(-10) }], [417, () => { seek(10) }],
    ])
    if (hidden) actions.set(13, toggle)
    function key(event: KeyboardEvent) {
      reveal()
      if (event.target instanceof HTMLInputElement) return
      const action = actions.get(remoteCode(event))
      if (!action) return
      event.preventDefault()
      if (!event.repeat) action()
    }
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('keydown', key, true) }
  })
  return { hidden, reveal, toggle, seek, failed }
}

function Chat({ api, room, pin }: Props & { pin: (value: boolean) => void }) {
  const [text, edit] = useState('')
  const [failed, fail] = useState(false)
  const [busy, wait] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const l = labels()
  async function send() {
    if (!text.trim() || busy) return
    wait(true)
    fail(false)
    try {
      await api.chat(room.id, text.trim())
      edit('')
    } catch { fail(true) } finally { wait(false) }
  }
  useLayoutEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  })
  return <Drawer icon="playlist" title={l.chat} label={l.chat} pin={pin}>{() => <>
    <div role="log" class="party-log" ref={log}>
      {room.recent_chat.map(entry => <p key={entry.id}><b>{entry.display_name}</b>: {entry.body}</p>)}
    </div>
    <form onSubmit={event => { event.preventDefault(); void send() }}>
      <div data-row="message"><input aria-label={l.chat} value={text} readOnly={busy}
        onInput={event => { edit(event.currentTarget.value) }} /></div>
      <div data-row="send"><button>{busy ? s.working : l.send}</button></div>
    </form>
    {failed && <p role="alert">{s.updateFailed}</p>}
  </>}</Drawer>
}

function Heading({ room, timeline, position }: Props & { position: () => number }) {
  const [, tick] = useState(0)
  useLayoutEffect(() => {
    if (!timeline.playing) return
    const timer = window.setInterval(() => { tick(Date.now()) }, 1000)
    return () => { window.clearInterval(timer) }
  }, [timeline.playing])
  const duration = room.duration_seconds
  const time = Math.min(duration, position())
  return <>
    <h1>{room.item_title}</h1>
    <div class="timeline" data-row="time">{clock(time)}
      <div><div class="played" style={{ width: `${String(duration ? time * 100 / duration : 0)}%` }} /></div>
      {clock(duration)}
    </div>
    {timeline.paused_by && <p>{s.pause} · {timeline.paused_by.display_name}</p>}
  </>
}

function LocalSettings({ media, room, stream, pin }: Props & {
  stream: ReturnType<typeof useStream>; pin: (value: boolean) => void
}) {
  const [values, set] = useState<Awaited<ReturnType<Playback['preferences']['playback']>>>()
  useLayoutEffect(() => {
    let active = true
    void media.preferences.playback().then(settings => { if (active) set(settings) }).catch(() => undefined)
    return () => { active = false }
  }, [media])
  useLayoutEffect(() => {
    if (stream.video && values?.volume !== undefined) stream.video.volume = values.volume
  }, [stream.video, values])
  if (!stream.video) return null
  return <div data-row="settings">
    <Captions client={media.client} id={room.item_id} video={stream.video} pin={pin}
      defaults={values?.captions} bitmap={undefined} anchor={stream.anchor} />
  </div>
}

function PlaybackButtons({ playing, controls }: { playing: boolean; controls: ReturnType<typeof useRemote> }) {
  return <>
    <Transport icon={playing ? 'pause' : 'play'} label={playing ? s.pause : s.play} action={controls.toggle} />
    <Transport icon="rewind" label={controlsText.back} action={() => { controls.seek(-10) }} />
    <Transport icon="forward" label={controlsText.forward} action={() => { controls.seek(10) }} />
  </>
}

export function Live(props: Props) {
  const { timeline, contrast, offline } = props
  const [chat, pin] = useState(false)
  const stream = useStream(props)
  const controls = useRemote(props, stream.position, chat || stream.failed || offline)
  const l = labels()
  useLayoutEffect(() => {
    if (!controls.hidden) document.querySelector<HTMLButtonElement>('.hud button')?.focus()
  }, [controls.hidden, stream.failed])
  return <main class={contrast ? 'player contrast' : 'player'} onMouseMove={controls.reveal}>
    <video ref={stream.bind} playsInline onClick={controls.toggle} />
    <section class={controls.hidden ? 'hud quiet' : 'hud'}>
      <Heading {...props} position={stream.position} />
      {offline && <p role="status">{l.reconnect}</p>}
      {controls.failed && <p role="alert">{s.updateFailed}</p>}
      {stream.failed && <p role="alert">{s.streamFailed}</p>}
      <div data-row="controls">
        {stream.failed && <button onClick={stream.retry}>{s.retry}</button>}
        <PlaybackButtons playing={timeline.playing} controls={controls} />
        <Chat {...props} pin={pin} />
        <button onClick={props.close}>{l.leave}</button>
      </div>
      <LocalSettings {...props} stream={stream} pin={pin} />
    </section>
  </main>
}
