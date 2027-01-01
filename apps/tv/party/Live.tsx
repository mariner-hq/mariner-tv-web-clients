import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../Icon.tsx'
import { social } from './social.ts'
import { Portrait } from './Portrait.tsx'
import type { Control, Parties, Room, Timeline } from '../api/party.ts'
import type { SharedMedia } from '../api/playback.ts'
import { Chat } from './Chat.tsx'
import { Timeline as Scrubber, Transport, Captions, labels as controlsText } from '../player/shared.ts'
import { PlayerLoader } from '../PlayerLoader.tsx'
import { useStream } from './stream.ts'
import { mediaKeys, remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'
import { labels } from './labels.ts'

interface Props {
  api: Parties
  media: SharedMedia
  room: Room
  viewer: string
  timeline: Timeline
  offline: boolean
  close: () => void
  contrast: boolean
}

function useVisibility(pinned: boolean) {
  const [hidden, hide] = useState(false)
  const timer = useRef<number>()
  function reveal() {
    hide(false)
    window.clearTimeout(timer.current)
    if (!pinned) timer.current = window.setTimeout(() => { hide(true) }, 3500)
  }
  useLayoutEffect(() => {
    reveal()
    return () => { window.clearTimeout(timer.current) }
  }, [pinned])
  return { hidden: hidden && !pinned, reveal }
}

function useRemote(props: Props, position: () => number, pinned: boolean) {
  const [failed, fail] = useState(false)
  const { api, room, timeline, close } = props
  const { hidden, reveal } = useVisibility(pinned || props.offline || failed || !timeline.playing)
  function send(body: Control) {
    if (props.offline || !timeline.session) return
    fail(false)
    void api.control(room.id, body).catch(() => { fail(true) })
  }
  const toggle = () => { send({ action: timeline.playing ? 'pause' : 'play' }) }
  const seek = (delta: number) => {
    send({ action: 'seek', position: Math.max(0, Math.min(room.duration_seconds, position() + delta)) })
  }
  useLayoutEffect(() => mediaKeys(window), [])
  useLayoutEffect(() => {
    const actions = new Map<number, () => void>([
      [415, () => { send({ action: 'play' }) }], [19, () => { send({ action: 'pause' }) }],
      [10252, toggle], [32, toggle], [413, close], [412, () => { seek(-10) }], [417, () => { seek(10) }],
    ])
    if (hidden) {
      actions.set(13, toggle)
      for (const code of [37, 38, 39, 40]) actions.set(code, reveal)
    }
    function key(event: KeyboardEvent) {
      if (document.querySelector('.party-live dialog[open]')) return
      reveal()
      const code = remoteCode(event)
      const action = code === 13 && event.repeat ? reveal : actions.get(code)
      if (!action) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) action()
    }
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('keydown', key, true) }
  })
  const jump = (position: number) => { send({ action: 'seek', position }) }
  const subtitle = (track_id: string | null) => { send({ action: 'set_subtitle', track_id }) }
  return { hidden, reveal, toggle, seek, jump, failed, subtitle }
}

function Presence({ room, viewer, offline, timeline }: Props) {
  const connected = room.seats.filter(seat => seat.connected)
  const people = connected.concat(room.seats.filter(seat => !seat.connected)).slice(0, 4)
  const l = labels()
  return <header role="group" class="live-group" aria-label={s.people}>
    <strong role="status"><Icon name="party" />{offline ? l.reconnect : `${l.live} · ${String(connected.length)}`}</strong>
    {people.map(seat => <span key={seat.user_id} data-away={!seat.connected}>
      <Portrait name={seat.display_name} avatar={seat.avatar_key} />
      <bdi>{seat.display_name}</bdi>
      {seat.user_id === viewer && <small>{social().you}</small>}
      {!seat.connected && <small>{social().away}</small>}
    </span>)}
    {room.seats.length > people.length && <span dir="ltr">+{room.seats.length - people.length}</span>}
    {!timeline.playing && <strong><Icon name="pause" />{s.pause}
      {timeline.paused_by && <bdi> · {timeline.paused_by.display_name}</bdi>}
    </strong>}
  </header>
}

function Heading({ room, media, timeline, position, seek, scrub }: Props & {
  position: () => number; seek: (time: number) => void; scrub: (value: boolean) => void
}) {
  const [, tick] = useState(0)
  useLayoutEffect(() => {
    if (!timeline.playing) return
    const timer = window.setInterval(() => { tick(Date.now()) }, 1000)
    return () => { window.clearInterval(timer) }
  }, [timeline.playing])
  const duration = room.duration_seconds
  const time = Math.min(duration, position())
  return <>
    <h1><bdi>{room.item_title}</bdi></h1>
    <Scrubber api={media} id={room.item_id} position={time} duration={duration} chapters={[]} seek={seek} scrub={scrub} />
  </>
}

function Settings({ media, room, stream, pin, controls, timeline, offline }: Props & {
  stream: ReturnType<typeof useStream>; pin: (value: boolean) => void; controls: ReturnType<typeof useRemote>
}) {
  const [values, set] = useState<Awaited<ReturnType<SharedMedia['preferences']['playback']>>>()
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
    <Captions client={media.client} id={room.item_id} video={stream.video} pin={pin} hidden={controls.hidden}
      shared={{ ...labels(), active: timeline.session?.subtitle_track_id ?? null,
        select: offline || !timeline.session ? undefined : controls.subtitle }}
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

function StreamStatus({ stream, offline }: { stream: ReturnType<typeof useStream>; offline: boolean }) {
  if (offline) return null
  if (stream.failed) return <p role="alert">{s.streamFailed}</p>
  return stream.buffering ? <PlayerLoader /> : null
}

function usePlaybackFocus(hidden: boolean, stream: ReturnType<typeof useStream>, editing: boolean) {
  useLayoutEffect(() => {
    if (!hidden && !editing) document.querySelector<HTMLButtonElement>('.hud button')?.focus()
  }, [hidden, stream.failed])
  useLayoutEffect(() => {
    if (!hidden && !editing && document.activeElement === document.body) {
      document.querySelector<HTMLButtonElement>('.hud button')?.focus()
    }
  }, [stream.canRetry])
}

export function Live(props: Props) {
  const { timeline, contrast } = props
  const [drawer, pin] = useState(false)
  const [scrubbing, scrub] = useState(false)
  const stream = useStream(props)
  const editing = drawer || scrubbing
  const controls = useRemote(props, stream.position, editing || stream.failed || stream.buffering)
  const l = labels()
  usePlaybackFocus(controls.hidden, stream, editing)
  return <main class={`player party-live${contrast ? ' contrast' : ''}`} onMouseMove={controls.reveal}>
    <video ref={stream.bind} playsInline onClick={() => { controls.reveal(); controls.toggle() }} />
    <section class={controls.hidden ? 'hud quiet' : 'hud'}>
      <Presence {...props} />
      {!controls.hidden && <Heading {...props} position={stream.position} seek={controls.jump} scrub={scrub} />}
      {controls.failed && <p role="alert">{s.changeFailed}</p>}
      <StreamStatus stream={stream} offline={props.offline} />
      <div data-row="controls">
        {stream.canRetry && <button onClick={stream.retry}>{s.retry}</button>}
        <PlaybackButtons playing={timeline.playing} controls={controls} />
        <Chat {...props} pin={pin} />
        <button onClick={props.close}><Icon name="close" />{l.leave}</button>
      </div>
      <Settings {...props} stream={stream} pin={pin} controls={controls} />
    </section>
  </main>
}
