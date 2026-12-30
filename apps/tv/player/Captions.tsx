import { useLayoutEffect, useState } from 'preact/hooks'
import { captionBlob, captionTracks, primaryAudio } from '../api/captions.ts'
import { preferred, type Defaults } from '../../../packages/captions/index.ts'
import type { transport } from '../api/transport.ts'
import { strings as s } from '../strings.ts'
import { CaptionPicker } from './captionsPicker.tsx'

interface Props {
  client: ReturnType<typeof transport>
  id: string
  video: HTMLVideoElement
  unavailable?: boolean
  anchor: number
  pin: (open: boolean) => void
  defaults: Defaults | undefined
  bitmap: string | undefined
  language?: string | null | undefined
  burn?: (track?: string) => void
}

type Tracks = Awaited<ReturnType<typeof captionTracks>>

function show(track: TextTrack, anchor: number) {
  // Changing times can reorder the live cue list.
  if (anchor && track.cues) {
    for (const cue of Array.from(track.cues)) {
      if (cue.endTime <= anchor) track.removeCue(cue)
      else {
        const start = Math.max(0, cue.startTime - anchor)
        cue.endTime -= anchor
        cue.startTime = start
      }
    }
  }
  track.mode = 'showing'
}

function useCaption({ client, id, video, anchor, unavailable }: Props, attempt: number, delay: number, selected?: Tracks[number]) {
  const [source, setSource] = useState<{ track: Tracks[number]; blob: Blob }>()
  const [failed, setFailed] = useState(false)
  useLayoutEffect(() => {
    setFailed(false)
    setSource(undefined)
    if (!selected) return
    let active = true
    void captionBlob(client, id, selected.id).then(blob => {
      if (active) setSource({ track: selected, blob })
    }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [client, id, selected, attempt])

  useLayoutEffect(() => {
    if (!source || source.track !== selected || failed || unavailable) return
    const element = document.createElement('track')
    const url = URL.createObjectURL(source.blob)
    element.kind = 'subtitles'
    element.label = selected.title || selected.language || selected.format
    element.srclang = selected.language || 'und'
    element.onload = () => { show(element.track, anchor - delay) }
    element.onerror = () => { setFailed(true) }
    element.src = url
    video.appendChild(element)
    element.track.mode = 'hidden'
    return () => {
      element.onload = element.onerror = null
      element.track.mode = 'disabled'
      element.remove()
      URL.revokeObjectURL(url)
    }
  }, [video, anchor, delay, source, selected, failed, unavailable])
  return failed
}

function useDefault({ client, id, defaults, language }: Props, tracks?: Tracks | null) {
  const [index, set] = useState(-1)
  useLayoutEffect(() => {
    if (!defaults || !tracks?.length) return
    let active = true
    if (defaults.mode === 'foreign_audio' && defaults.language && language === undefined) {
      void primaryAudio(client, id).catch(() => undefined).then(audio => {
        if (active) set(preferred(tracks, defaults, audio))
      })
    } else set(preferred(tracks, defaults, language))
    return () => { active = false }
  }, [client, id, tracks, defaults, language])
  return index
}

function useTracks({ client, id, burn }: Props) {
  const textOnly = !burn
  const [list, setList] = useState<{ client: Props['client']; id: string; tracks: Tracks | null }>()
  const [attempt, retry] = useState(0)
  useLayoutEffect(() => {
    let active = true
    void captionTracks(client, id).then(tracks => {
      if (active) setList({ client, id, tracks: textOnly ? tracks.filter(track => track.servable) : tracks })
    }, () => { if (active) setList({ client, id, tracks: null }) })
    return () => { active = false }
  }, [client, id, attempt, textOnly])
  const tracks = list?.client === client && list.id === id ? list.tracks : undefined
  return { tracks, retry: () => { retry(attempt + 1) } }
}

function useSelection(props: Props, tracks?: Tracks | null) {
  const [manual, select] = useState<number>()
  const automatic = useDefault(props, tracks)
  const index = props.bitmap && tracks ? tracks.findIndex(track => track.id === props.bitmap) : manual ?? automatic
  return { index, select, selected: tracks?.[index] }
}

export function Captions(props: Props) {
  const { tracks, retry } = useTracks(props)
  const { index, select, selected } = useSelection(props, tracks)
  const [reload, refresh] = useState(0)
  const [delay, adjust] = useState(0)
  const failed = useCaption(props, reload, delay, selected?.servable ? selected : undefined)
  if (tracks === null && !props.unavailable) return <button onClick={retry}>{s.captionFailed} {s.retry}</button>
  if (!tracks?.length) return null
  return <CaptionPicker tracks={tracks} video={props.video} pin={props.pin} index={index} failed={failed}
    delay={delay} adjust={adjust} unavailable={!!props.unavailable}
    select={next => {
      if (failed && next === index) refresh(reload + 1)
      const track = tracks[next]
      props.burn?.(track && !track.servable ? track.id : undefined)
      select(next)
    }} />
}
