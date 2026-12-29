import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Playback } from '../api/playback.ts'
import type { FinishTarget } from '../api/preferences.ts'
import { strings as s } from '../strings.ts'
import { Icon } from '../Icon.tsx'
import { Timeline, Transport } from './Transport.tsx'
import { mediaKeys, remoteCode } from '../remote.ts'
import { Captions } from './Captions.tsx'
import { Audio, audioLabel, useAudio } from './Audio.tsx'
import { Finish } from './Finish.tsx'
import { Chapters } from './Markers.tsx'
import { useExtras } from './extras.ts'
import { QualityPicker, SpeedPicker } from './Settings.tsx'
import { labels } from './strings.ts'
import { useSession, type Selection } from './session.ts'

export type { Selection }
interface Props {
  selection: Selection
  api: Playback
  close: () => void
  finish: (target: FinishTarget) => void
  next: (selection: Selection) => void
  contrast: boolean
}

function useSuspend(video: HTMLVideoElement | null) {
  useLayoutEffect(() => {
    const pause = () => { video?.pause() }
    const background = () => { if (document.hidden) pause() }
    document.addEventListener('visibilitychange', background)
    video?.addEventListener('playing', background)
    window.addEventListener('pagehide', pause)
    return () => {
      document.removeEventListener('visibilitychange', background)
      video?.removeEventListener('playing', background)
      window.removeEventListener('pagehide', pause)
    }
  }, [video])
}

function quietActions(actions: Map<number, () => void>, seek: (delta: number) => void, toggle: () => void,
  focus: { current: HTMLElement | null }) {
  actions.set(38, () => { focus.current = document.querySelector('.timeline input') })
  actions.set(40, () => { focus.current = document.querySelector('.hud button') })
  actions.set(37, () => { seek(-10) })
  actions.set(39, () => { seek(10) })
  actions.set(13, () => {
    const skip = document.querySelector<HTMLButtonElement>('.quiet .intro')
    if (skip) skip.click()
    else toggle()
  })
}

function useControls(video: HTMLVideoElement | null, close: Props['close'], session: ReturnType<typeof useSession>, waiting: boolean) {
  useSuspend(video)
  const { stream, warning, ended, failed } = session
  const current = useRef(session)
  current.current = session
  const [drawer, pin] = useState(false)
  const pinned = waiting || !stream || warning || ended || failed || drawer
  const [hidden, hide] = useState(false)
  const focus = useRef<HTMLElement | null>(null)
  const [activity, wake] = useState(0)
  const [paused, pause] = useState(true)
  const [scrubbing, scrub] = useState(false)
  useLayoutEffect(() => mediaKeys(window), [])
  const reveal = () => { hide(false); wake(Date.now()) }
  const play = () => { void video?.play().catch(() => { pause(true) }) }
  const toggle = () => { if (video?.paused) play(); else video?.pause() }
  useEffect(() => {
    if (paused || scrubbing || pinned) {
      hide(false)
      return
    }
    const timer = window.setTimeout(() => { hide(true) }, 3000)
    return () => { window.clearTimeout(timer) }
  }, [paused, activity, scrubbing, pinned])
  const quiet = hidden && !paused && !pinned
  useLayoutEffect(() => {
    const seek = (delta: number) => { current.current.seek(current.current.position + delta) }
    const actions = new Map<number, () => void>([
      [415, play], [19, () => { video?.pause() }], [413, close], [10252, toggle], [32, toggle],
      [412, () => { seek(-10) }], [417, () => { seek(10) }],
    ])
    if (quiet) quietActions(actions, seek, toggle, focus)
    const key = (event: KeyboardEvent) => {
      reveal()
      const code = remoteCode(event)
      if ((ended || failed) && code !== 413) return
      if (drawer && code === 32) return
      const action = actions.get(code)
      if (!action) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) action()
    }
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('keydown', key, true) }
  }, [quiet, ended, failed, drawer, video, close])
  return { reveal, pause, toggle, paused, scrub, hidden: quiet, pin, focus }
}

interface ButtonsProps {
  session: ReturnType<typeof useSession>
  controls: ReturnType<typeof useControls>
  extras: ReturnType<typeof useExtras>
  video: HTMLVideoElement | null
  props: Props
}

function Buttons({ session, controls, extras, props }: ButtonsProps) {
  const { position, seek } = session
  const { skip, following } = extras
  if (session.failed) return <>
    <button onClick={session.retry}><Icon name="restart" />{s.retry}</button>
    {session.audio !== undefined && <button onClick={() => { session.selectAudio() }}>{audioLabel()}: {labels.auto}</button>}
    {session.bitmap && <button onClick={() => { session.subtitles() }}>{s.captions}: {s.off}</button>}
  </>
  return <>
    <Transport icon={controls.paused ? 'play' : 'pause'} label={controls.paused ? s.play : s.pause} action={controls.toggle} />
    <Transport icon="rewind" label={labels.back} action={() => { seek(position - 10) }} />
    <Transport icon="forward" label={labels.forward} action={() => { seek(position + 10) }} />
    {skip && <button class="intro" onClick={() => { seek(skip.target) }}><Icon name="next" />{skip.label}</button>}
    {following && <Transport icon="next" label={s.nextEpisode} detail={following.title}
      action={() => { props.next(following) }} />}
  </>
}

function Settings({ session, controls, props, video, extras }: ButtonsProps) {
  const tracks = useAudio(props.api, props.selection.id)
  if (!video || session.failed) return null
  return <div data-row="settings">
    <SpeedPicker video={video} pin={controls.pin} />
    {!!session.quality?.levels.length && <QualityPicker quality={session.quality} pin={controls.pin} />}
    <Captions client={props.api.client} id={props.selection.id} video={video} pin={controls.pin}
      language={tracks.find(track => track.track_index === session.audio)?.language}
      defaults={extras.settings?.captions} bitmap={session.bitmap} burn={session.subtitles}
      anchor={session.stream?.start_seconds ?? 0} />
    <Chapters chapters={extras.chapters} position={session.position} seek={session.seek} pin={controls.pin} />
    <Audio tracks={tracks} session={session} pin={controls.pin} />
  </div>
}

function Status({ session, waiting }: { session: ReturnType<typeof useSession>; waiting: boolean }) {
  if (session.failed) return <p role="alert">{s.streamFailed}</p>
  if (waiting || !session.stream) return <p role="status">{s.preparing}</p>
  return session.warning ? <p role="alert">{s.saveFailed}</p> : null
}

export function Player(props: Props) {
  const { selection, api, close, contrast } = props
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const session = useSession(api, selection, video)
  const { position, ended, failed } = session
  const extras = useExtras(api, selection.id, position, session.duration)
  useEffect(() => {
    const volume = extras.settings?.volume
    if (video && volume !== undefined) video.volume = volume
  }, [video, extras.settings])
  const [waiting, wait] = useState(true)
  const controls = useControls(video, close, session, waiting)
  useLayoutEffect(() => {
    if (ended) return
    if (controls.hidden) {
      const target = document.querySelector<HTMLButtonElement>('.quiet .intro') ?? video
      target?.focus()
    } else if (controls.focus.current) {
      controls.focus.current.focus()
      controls.focus.current = null
    } else if (document.activeElement === document.body || document.activeElement === video || failed) {
      document.querySelector<HTMLButtonElement>('.player button')?.focus()
    }
  }, [failed, ended, controls.hidden, extras.skip?.target, session.stream])
  return <main class={contrast ? 'player contrast' : 'player'} onMouseMove={controls.reveal}>
    <video ref={setVideo} tabIndex={-1} autoPlay playsInline onClick={ended || failed ? undefined : controls.toggle} onWaiting={() => { wait(true) }}
      onPlaying={() => { wait(false); controls.pause(false) }} onCanPlay={() => { wait(false) }}
      onPause={() => { controls.pause(true) }} onEnded={() => { controls.pause(true) }} />
    <section class={controls.hidden ? 'hud quiet' : 'hud'}>
      {ended ? <>
        {session.warning && <p role="alert">{s.saveFailed}</p>}
        <Finish following={extras.following} delay={extras.delay} next={props.next}
          restart={session.restart} close={close} finish={props.finish} target={extras.target} />
      </> : <>
        <h1>{selection.title}</h1>
        <Status session={session} waiting={waiting} />
        {!failed && <Timeline api={api} id={selection.id} position={position} duration={session.duration} seek={session.seek}
          chapters={extras.chapters} scrub={controls.scrub} />}
        <div data-row="controls">
          <Buttons session={session} controls={controls} extras={extras} video={video} props={props} />
          <Transport icon="stop" label={s.stop} action={close} />
        </div>
        <Settings session={session} controls={controls} props={props} video={video} extras={extras} />
      </>}
    </section>
  </main>
}
