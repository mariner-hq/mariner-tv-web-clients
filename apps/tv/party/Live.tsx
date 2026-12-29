import { useLayoutEffect, useMemo, useState } from 'preact/hooks'
import type { Control, Parties, Room, Timeline } from '../api/party.ts'
import type { Playback } from '../api/playback.ts'
import { Chat } from './Chat.tsx'
import { Timeline as Scrubber, Transport } from '../player/Transport.tsx'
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
    if (pinned || props.offline || failed || !timeline.playing) {
      hide(false)
      return
    }
    const timer = window.setTimeout(() => { hide(true) }, 3500)
    return () => { window.clearTimeout(timer) }
  }, [pinned, props.offline, failed, activity, timeline.playing])
  useLayoutEffect(() => {
    const actions = new Map<number, () => void>([
      [415, () => { send({ action: 'play' }) }], [19, () => { send({ action: 'pause' }) }],
      [10252, toggle], [32, toggle], [413, close], [412, () => { seek(-10) }], [417, () => { seek(10) }],
    ])
    if (hidden) actions.set(13, toggle)
    function key(event: KeyboardEvent) {
      reveal()
      if (event.target instanceof HTMLInputElement || (event.target instanceof Element && event.target.closest('dialog'))) return
      const action = actions.get(remoteCode(event))
      if (!action) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) action()
    }
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('keydown', key, true) }
  })
  const jump = (position: number) => { send({ action: 'seek', position }) }
  return { hidden, reveal, toggle, seek, jump, failed }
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
    <h1>{room.item_title}</h1>
    <Scrubber api={media} id={room.item_id} position={time} duration={duration} chapters={[]} seek={seek} scrub={scrub} />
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
  const [drawer, pin] = useState(false)
  const [scrubbing, scrub] = useState(false)
  const stream = useStream(props)
  const controls = useRemote(props, stream.position, drawer || scrubbing || stream.failed)
  const l = labels()
  useLayoutEffect(() => {
    if (!controls.hidden) document.querySelector<HTMLButtonElement>('.hud button')?.focus()
  }, [controls.hidden, stream.failed])
  return <main class={contrast ? 'player contrast' : 'player'} onMouseMove={controls.reveal}>
    <video ref={stream.bind} playsInline onClick={controls.toggle} />
    <section class={controls.hidden ? 'hud quiet' : 'hud'}>
      {!controls.hidden && <Heading {...props} position={stream.position} seek={controls.jump} scrub={scrub} />}
      {offline && <p role="status">{l.reconnect}</p>}
      {controls.failed && <p role="alert">{s.changeFailed}</p>}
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
