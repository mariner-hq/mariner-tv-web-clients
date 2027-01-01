import { useEffect, useLayoutEffect, useMemo, useState } from 'preact/hooks'
import { playback, type Playback, type SoloMedia } from '../api/playback.ts'
import type { FinishTarget } from '../api/preferences.ts'
import { strings as s } from '../strings.ts'
import { Icon } from '../Icon.tsx'
import { baseline, videoFormats } from '../mediaSupport.ts'
import { Timeline, Transport } from './Transport.tsx'
import { useControls } from './controls.ts'
import { Captions } from './Captions.tsx'
import { Audio, audioLabel, useAudio } from './Audio.tsx'
import { DynamicRange } from './DynamicRange.tsx'
import { Finish } from './Finish.tsx'
import { ResumeChoice } from './ResumeChoice.tsx'
import { Chapters } from './Markers.tsx'
import { useExtras } from './extras.ts'
import { QualityPicker, SpeedPicker } from './Settings.tsx'
import { labels } from './strings.ts'
import { useSession, type Selection } from './session.ts'
import { Heading, Retry, Status, bufferStyle, useReadiness } from './Hud.tsx'

export type { Selection }
interface Props<T = Playback> {
  selection: Selection
  api: T
  close: () => void
  finish: (target: FinishTarget) => void
  next: (selection: Selection) => void
  contrast: boolean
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
  const { skip, previous, following } = extras
  if (session.failed) return <>
    <button onClick={session.retry}><Icon name="restart" />{s.retry}</button>
    {session.hdr && <button onClick={session.toggleHdr}>SDR</button>}
    {session.audio !== undefined && <button onClick={() => { session.selectAudio() }}>{audioLabel()}: {labels.auto}</button>}
    {session.bitmap && <button onClick={() => { session.subtitles() }}>{s.captions}: {s.off}</button>}
  </>
  return <>
    <Transport icon={controls.paused ? 'play' : 'pause'} label={controls.paused ? s.play : s.pause} action={controls.toggle} />
    <Transport icon="rewind" label={labels.back} action={() => { seek(position - 10) }} />
    <Transport icon="forward" label={labels.forward} action={() => { seek(position + 10) }} />
    {skip && <button class="intro" onClick={() => { seek(skip.target) }}><Icon name="next" />{skip.label}</button>}
    {previous && <Transport icon="previous" label={labels.previous} detail={previous.title}
      action={() => { props.next(previous) }} />}
    {following && <Transport icon="next" label={s.nextEpisode} detail={following.title}
      action={() => { props.next(following) }} />}
  </>
}

function Settings({ session, controls, props, video, extras }: ButtonsProps) {
  const tracks = useAudio(props.api, props.selection.id)
  if (!video) return null
  const available = !session.failed
  return <div data-row={available ? 'settings' : undefined}>
    {available && <>
      <SpeedPicker video={video} pin={controls.pin} />
      {!!session.quality?.levels.length && <QualityPicker quality={session.quality} pin={controls.pin} />}
    </>}
    <Captions client={props.api.client} id={props.selection.id} video={video} pin={controls.pin} hidden={controls.hidden} unavailable={session.failed}
      language={selectedLanguage(tracks, session.audio)}
      defaults={extras.settings?.captions} bitmap={session.bitmap} burn={session.subtitles}
      anchor={session.anchor} />
    {available && <>
      <Chapters chapters={extras.chapters} position={session.position} seek={session.seek} pin={controls.pin} />
      <Audio tracks={tracks} session={session} pin={controls.pin} />
      <DynamicRange client={props.api.client} id={props.selection.id} session={session} />
    </>}
  </div>
}

function usePlayerFocus({ controls, session, extras, video }: ButtonsProps, waiting: boolean) {
  const { failed, ended } = session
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
  }, [failed, ended, controls.hidden, extras.skip?.target, session.stream, waiting, session.request])
}

function selectedLanguage(tracks: ReturnType<typeof useAudio>, index?: number) {
  if (index === undefined) return undefined
  // An untagged alternate track must not inherit the primary track's language.
  return tracks.find(track => track.track_index === index)?.language ?? null
}

export function Player(input: Props<SoloMedia>) {
  const api = useMemo(() => playback(input.api), [input.api])
  const props = { ...input, api }
  const [selected, choose] = useState<Selection>()
  if (!baseline() && !videoFormats().some(([, supported]) => supported)) {
    return <Unsupported {...props} />
  }
  if (props.selection.mode === 'ask' && !selected) return <ResumeChoice {...props} choose={choose} />
  return <Solo {...props} selection={selected ?? props.selection} />
}

const unavailable: Record<string, string> = {
  de: 'Dieser Fernseher unterstützt die Videowiedergabe nicht. Versuche ein anderes Gerät.',
  es: 'Este televisor no admite la reproducción de vídeo. Prueba otro dispositivo.',
  fr: 'Ce téléviseur ne prend pas en charge la lecture vidéo. Essayez un autre appareil.',
  pt: 'Esta TV não suporta a reprodução de vídeo. Experimente outro dispositivo.',
  ar: 'لا يدعم هذا التلفاز تشغيل الفيديو. جرّب جهازًا آخر.',
}

function Unsupported({ close, contrast }: Props) {
  useLayoutEffect(() => { document.querySelector<HTMLButtonElement>('main button')?.focus() }, [])
  return <main class={contrast ? 'browse contrast' : 'browse'}>
    <p role="alert">{unavailable[document.documentElement.lang] ?? 'This TV cannot play video. Try another device.'}</p>
    <div data-row="exit"><button onClick={close}>{s.back}</button></div>
  </main>
}

function Solo(props: Props) {
  const { selection, api, close, contrast } = props
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const session = useSession(api, selection, video)
  const { position, ended, failed } = session
  const extras = useExtras(api, selection.id, position, session.duration)
  useEffect(() => {
    const volume = extras.settings?.volume
    if (video && volume !== undefined) video.volume = volume
  }, [video, extras.settings])
  const { ready, waiting, target, stall } = useReadiness(session)
  const controls = useControls(video, close, session, waiting)
  const buttons = { session, controls, extras, video, props }
  usePlayerFocus(buttons, waiting)
  return <main class={`player solo${contrast ? ' contrast' : ''}`} onMouseMove={controls.reveal}>
    <video ref={setVideo} tabIndex={-1} playsInline
      onClick={ended || failed ? undefined : controls.toggle} onWaiting={event => { stall(event.currentTarget) }}
      onPlaying={() => { ready(); controls.pause(false) }}
      onCanPlay={event => { session.confirmed(); ready(); controls.pause(event.currentTarget.paused) }}
      onPause={() => { controls.pause(true) }} onEnded={() => { controls.pause(true) }} />
    <section class={controls.hidden ? 'hud quiet' : 'hud'} style={bufferStyle(session, video, controls.hidden)}>
      {ended ? <>
        {session.warning && <p role="alert">{s.saveFailed}</p>}
        <Finish title={selection.title} following={extras.following} delay={extras.delay} next={props.next}
          restart={session.restart} close={close} finish={props.finish} target={extras.target} />
      </> : <>
        <Heading title={selection.title} chapters={extras.chapters} session={session} />
        <Status session={session} waiting={waiting} target={target} />
        {!failed && <Timeline api={api} id={selection.id} position={position} duration={session.duration} seek={session.seek}
          chapters={extras.chapters} scrub={controls.scrub} />}
        <div data-row="controls">
          <Buttons {...buttons} />
          <Retry waiting={waiting} session={session} />
          <Transport icon="stop" label={s.stop} action={close} />
        </div>
        <Settings {...buttons} />
      </>}
    </section>
  </main>
}
