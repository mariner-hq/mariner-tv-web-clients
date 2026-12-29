import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { clock } from '../../../packages/playback/index.ts'
import type { Playback } from '../api/playback.ts'
import type { FinishTarget } from '../api/preferences.ts'
import { strings as s } from '../strings.ts'
import { Icon } from '../Icon.tsx'
import { mediaKeys, remoteCode } from '../remote.ts'
import { Captions } from './Captions.tsx'
import { Finish } from './Finish.tsx'
import { Chapters, useMarkers } from './Markers.tsx'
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

function useExtras(api: Playback, id: string, position: number, duration: number) {
  const [following, setFollowing] = useState<Selection>()
  const [settings, setSettings] = useState<Awaited<ReturnType<Playback['preferences']['playback']>>>()
  const markers = useMarkers(api, id, position, duration)
  useEffect(() => {
    let active = true
    void api.preferences.playback().then(data => { if (active) setSettings(data) }).catch(() => undefined)
    void api.next(id).then(item => {
      if (!active || !item?.id || item.id === id) return
      setFollowing({ id: item.id, title: item.title || s.nextEpisode, restart: false })
    }).catch(() => undefined)
    return () => { active = false }
  }, [api, id])
  return { following, ...markers, settings, delay: settings?.delay, target: settings?.finish ?? 'stay' }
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
  const skip = document.querySelector<HTMLButtonElement>('.quiet .intro')
  actions.set(13, skip ? () => { skip.click() } : toggle)
}

function useControls(video: HTMLVideoElement | null, close: Props['close'], session: ReturnType<typeof useSession>, waiting: boolean) {
  useSuspend(video)
  const { position, stream, warning, ended, failed } = session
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
    const seek = (delta: number) => { session.seek(position + delta) }
    const actions = new Map<number, () => void>([
      [415, play], [19, () => { video?.pause() }], [413, close], [10252, toggle], [32, toggle],
      [412, () => { seek(-10) }], [417, () => { seek(10) }],
    ])
    if (quiet) quietActions(actions, seek, toggle, focus)
    const key = (event: KeyboardEvent) => {
      reveal()
      const code = remoteCode(event)
      if ((ended || failed) && code !== 413) return
      const action = actions.get(code)
      if (!action) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) action()
    }
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('keydown', key, true)
    }
  })
  return { reveal, pause, toggle, paused, scrub, scrubbing, hidden: quiet, pin, focus }
}

interface ButtonsProps {
  session: ReturnType<typeof useSession>
  controls: ReturnType<typeof useControls>
  extras: ReturnType<typeof useExtras>
  video: HTMLVideoElement | null
  props: Props
}

interface TransportProps {
  icon: 'play' | 'pause' | 'rewind' | 'forward' | 'next' | 'stop'
  label: string
  action: () => void
}

function Transport({ icon, label, action }: TransportProps) {
  return <button class="transport" aria-label={label} onClick={action}>
    <Icon name={icon} />
    {(icon === 'rewind' || icon === 'forward') && <b aria-hidden="true">10</b>}
    <span>{label}</span>
  </button>
}

function Buttons({ session, controls, extras, props }: ButtonsProps) {
  const { position, seek } = session
  const { skip, following } = extras
  if (session.failed) return <>
    <button onClick={session.retry}><Icon name="restart" />{s.retry}</button>
    {session.bitmap && <button onClick={() => { session.subtitles() }}>{s.captions}: {s.off}</button>}
  </>
  return <>
    <Transport icon={controls.paused ? 'play' : 'pause'} label={controls.paused ? s.play : s.pause} action={controls.toggle} />
    <Transport icon="rewind" label={labels.back} action={() => { seek(position - 10) }} />
    <Transport icon="forward" label={labels.forward} action={() => { seek(position + 10) }} />
    {skip && <button class="intro" onClick={() => { seek(skip.target) }}><Icon name="next" />{skip.label}</button>}
    {following && <Transport icon="next" label={s.nextEpisode} action={() => { props.next(following) }} />}
  </>
}

function Settings({ session, controls, props, video, extras }: ButtonsProps) {
  if (!video || session.failed) return null
  return <div data-row="settings">
    <SpeedPicker video={video} pin={controls.pin} />
    {!!session.quality?.levels.length && <QualityPicker quality={session.quality} pin={controls.pin} />}
    <Captions client={props.api.client} id={props.selection.id} video={video} pin={controls.pin}
      defaults={extras.settings?.captions} bitmap={session.bitmap} burn={session.subtitles}
      anchor={session.stream?.start_seconds ?? 0} />
    <Chapters chapters={extras.chapters} position={session.position} seek={session.seek} pin={controls.pin} />
  </div>
}

function Timeline({ session, controls }: Pick<ButtonsProps, 'session' | 'controls'>) {
  const { position, duration, seek } = session
  const [preview, show] = useState<number>()
  const time = preview ?? position
  const step = Math.max(1, Math.round(duration / 120))
  const commit = () => {
    if (preview !== undefined) seek(preview)
    show(undefined)
    document.querySelector<HTMLButtonElement>('.hud button')?.focus()
  }
  return <>
    {controls.scrubbing && <p class="seek-hint">{labels.seek}</p>}
    <div class="timeline" data-row="timeline">{clock(time)}
      <div>
        <div class="played" style={{ width: `${String(duration ? Math.min(100, time * 100 / duration) : 0)}%` }} />
        <input type="range" min={0} max={duration || 1} step={step} disabled={!duration}
          aria-label={s.seek} aria-valuetext={clock(time)} value={time}
          onInput={event => { show(event.currentTarget.valueAsNumber) }}
          onFocus={() => { controls.scrub(true) }}
          onBlur={() => { controls.scrub(false); show(undefined) }} onMouseUp={commit}
          onKeyDown={event => {
            if (remoteCode(event) !== 13) return
            event.preventDefault()
            commit()
          }} />
      </div>{clock(duration)}
    </div>
  </>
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
        {!failed && <Timeline session={session} controls={controls} />}
        <div data-row="controls">
          <Buttons session={session} controls={controls} extras={extras} video={video} props={props} />
          <Transport icon="stop" label={s.stop} action={close} />
        </div>
        <Settings session={session} controls={controls} props={props} video={video} extras={extras} />
      </>}
    </section>
  </main>
}
