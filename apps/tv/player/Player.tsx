import { useEffect, useLayoutEffect, useState } from 'preact/hooks'
import { clock } from '../../../packages/playback/index.ts'
import type { Playback } from '../api/playback.ts'
import { strings as s } from '../strings.ts'
import { mediaKeys, remoteCode } from '../remote.ts'
import { Captions } from './Captions.tsx'
import { Finish } from './Finish.tsx'
import { labels } from './strings.ts'
import { useSession, type Selection } from './session.ts'

export type { Selection }
interface Props {
  selection: Selection
  api: Playback
  close: () => void
  next: (selection: Selection) => void
  contrast: boolean
}

function useExtras(api: Playback, id: string, position: number) {
  const [following, setFollowing] = useState<Selection>()
  const [delay, setDelay] = useState<number>()
  const [segments, setSegments] = useState<Awaited<ReturnType<Playback['markers']>>>()
  useEffect(() => {
    let active = true
    void api.markers(id).then(setSegments).catch(() => undefined)
    void api.next(id).then(item => {
      if (!active || !item?.id || item.id === id) return
      setFollowing({ id: item.id, title: item.title || s.nextEpisode, restart: false })
      return api.autoplayDelay().then(setDelay)
    }).catch(() => undefined)
    return () => { active = false }
  }, [api, id])
  const segment = segments?.markers.find(m => m.start_seconds <= position && m.end_seconds && position < m.end_seconds)
  return { following, delay, intro: segment?.kind === 'intro' ? segment.end_seconds : undefined }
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

function useControls(video: HTMLVideoElement | null, close: Props['close'], session: ReturnType<typeof useSession>, waiting: boolean) {
  useSuspend(video)
  const { position, stream, warning, ended, failed } = session
  const pinned = waiting || !stream || warning || ended || failed
  const [hidden, hide] = useState(false)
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
    if (quiet) {
      actions.set(37, () => { seek(-10) })
      actions.set(39, () => { seek(10) })
      const skip = document.querySelector<HTMLButtonElement>('.quiet .intro')
      actions.set(13, skip ? () => { skip.click() } : toggle)
    }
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
  return { reveal, pause, toggle, paused, scrub, scrubbing, hidden: quiet }
}

interface ButtonsProps {
  session: ReturnType<typeof useSession>
  controls: ReturnType<typeof useControls>
  extras: ReturnType<typeof useExtras>
  video: HTMLVideoElement | null
  props: Props
}

function Buttons({ session, controls, extras, video, props }: ButtonsProps) {
  const { position, stream, seek } = session
  const { intro, following } = extras
  if (session.failed) return <button onClick={session.retry}>{s.retry}</button>
  return <>
    <button onClick={controls.toggle}>{controls.paused ? s.play : s.pause}</button>
    <button aria-label={labels.back} onClick={() => { seek(position - 10) }}>↶ 10 s</button>
    <button aria-label={labels.forward} onClick={() => { seek(position + 10) }}>↷ 10 s</button>
    {intro && <button class="intro" onClick={() => { seek(intro) }}>{s.skip}</button>}
    {following && <button onClick={() => { props.next(following) }}>{s.nextEpisode}</button>}
    {video && <Captions client={props.api.client} id={props.selection.id} video={video} anchor={stream?.start_seconds ?? 0} />}
  </>
}

function Timeline({ session, controls }: Pick<ButtonsProps, 'session' | 'controls'>) {
  const { position, duration, seek } = session
  const [preview, show] = useState<number>()
  const time = preview ?? position
  const step = Math.max(1, Math.round(duration / 120))
  const commit = () => {
    if (preview === undefined) return
    seek(preview)
    show(undefined)
  }
  return <>
    {controls.scrubbing && <p class="seek-hint">{labels.seek}</p>}
    <div class="timeline" data-row="timeline">{clock(time)}
      <div>
        <progress value={time} max={duration || 1} />
        <input type="range" min={0} max={duration || 1} step={step} disabled={!duration}
          aria-label={s.seek} aria-valuetext={clock(time)} value={time}
          onInput={event => { show(event.currentTarget.valueAsNumber) }}
          onFocus={() => { controls.scrub(true) }}
          onBlur={() => { controls.scrub(false); show(undefined) }} onMouseUp={commit}
          onKeyDown={event => { if (remoteCode(event) === 13) commit() }} />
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
  const extras = useExtras(api, selection.id, position)
  const [waiting, wait] = useState(true)
  const controls = useControls(video, close, session, waiting)
  useLayoutEffect(() => {
    if (ended) return
    if (controls.hidden) {
      const target = document.querySelector<HTMLButtonElement>('.quiet .intro') ?? video
      target?.focus()
    } else if (document.activeElement === document.body || document.activeElement === video || failed) {
      document.querySelector<HTMLButtonElement>('.player button')?.focus()
    }
  }, [failed, ended, controls.hidden, extras.intro])
  return <main class={contrast ? 'player contrast' : 'player'} onMouseMove={controls.reveal}>
    <video ref={setVideo} tabIndex={-1} autoPlay playsInline onClick={ended || failed ? undefined : controls.toggle} onWaiting={() => { wait(true) }}
      onPlaying={() => { wait(false); controls.pause(false) }} onCanPlay={() => { wait(false) }}
      onPause={() => { controls.pause(true) }} onEnded={() => { controls.pause(true) }} />
    <section class={controls.hidden ? 'hud quiet' : 'hud'}>
      {ended ? <>
        {session.warning && <p role="alert">{s.saveFailed}</p>}
        <Finish following={extras.following} delay={extras.delay} next={props.next} restart={session.restart} close={close} />
      </> : <>
        <h1>{selection.title}</h1>
        <Status session={session} waiting={waiting} />
        {!failed && <Timeline session={session} controls={controls} />}
        <div data-row="controls">
          <Buttons session={session} controls={controls} extras={extras} video={video} props={props} />
          <button onClick={close}>{s.stop}</button>
        </div>
      </>}
    </section>
  </main>
}
