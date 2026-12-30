import { useLayoutEffect, useMemo, useState } from 'preact/hooks'
import { captionBlob, captionTracks } from '../api/captions.ts'
import { technical } from '../api/technical.ts'
import { preferred, type Defaults } from '../../../packages/captions/index.ts'
import type { transport } from '../api/transport.ts'
import { strings as s } from '../strings.ts'
import { CaptionPicker, SharedPicker, type SharedCaptions } from './captionsPicker.tsx'
import { raiseCaptions } from './cuePlacement.ts'

interface Props {
  client: ReturnType<typeof transport>
  id: string
  video: HTMLVideoElement
  hidden: boolean
  unavailable?: boolean
  anchor: number
  pin: (open: boolean) => void
  defaults: Defaults | undefined
  bitmap: string | undefined
  language?: string | null | undefined
  burn?: (track?: string) => void
  shared?: SharedCaptions
}

type Tracks = Awaited<ReturnType<typeof captionTracks>>
type Track = Tracks[number] & { preview?: Blob }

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

function useCaption({ client, id, video, anchor, unavailable, hidden }: Props, attempt: number, delay: number, selected?: Track) {
  const [source, setSource] = useState<{ track: Tracks[number]; blob: Blob }>()
  const [failed, setFailed] = useState(false)
  useLayoutEffect(() => {
    setFailed(false)
    setSource(undefined)
    if (!selected) return
    let active = true
    const load = selected.preview ? Promise.resolve(selected.preview) : captionBlob(client, id, selected.id)
    void load.then(blob => {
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
  useLayoutEffect(() => {
    const track = video.querySelector('track')?.track
    if (track && !hidden) return raiseCaptions(track)
    return undefined
  }, [video, anchor, delay, source, selected, failed, unavailable, hidden])
  return failed
}

function useTracks({ client, id, burn, defaults, language }: Props) {
  const textOnly = !burn
  const [primary, setPrimary] = useState<string | null>()
  const [list, setList] = useState<{ client: Props['client']; id: string; tracks: Tracks | null }>()
  const [attempt, retry] = useState(0)
  useLayoutEffect(() => {
    let active = true
    let latest = captionTracks(client, id)
    function display(request: Promise<Tracks>) {
      void request.then(tracks => {
        if (!active || latest !== request) return
        setList({ client, id, tracks })
      }, () => {
        if (active && latest === request) setList(previous =>
          previous?.client === client && previous.id === id ? previous : { client, id, tracks: null })
      })
    }
    display(latest)
    const stop = technical(client, id, (info, refreshed) => {
      setPrimary(info?.audio_tracks[0]?.language)
      if (!refreshed || info?.probe_state !== 'ok' || !info.subtitle_tracks?.length) return
      latest = captionTracks(client, id)
      display(latest)
    })
    return () => { active = false; stop() }
  }, [client, id, attempt])
  const all = list?.client === client && list.id === id ? list.tracks : undefined
  const tracks = useMemo(() => textOnly && all ? all.filter(track => track.servable) : all, [all, textOnly])
  const spoken = language === undefined ? primary : language
  const automatic = useMemo(() => tracks && defaults ? preferred(tracks, defaults, spoken) : -1, [tracks, defaults, spoken])
  return { all, tracks, automatic, retry: () => { retry(attempt + 1) } }
}

function useSelection(props: Props, automatic: number, choices?: Tracks | null) {
  const [manual, select] = useState<string | null>()
  const id = props.bitmap ?? manual
  const index = id === undefined ? automatic : choices?.findIndex(track => track.id === id) ?? -1
  return { index, select }
}

export function Captions(props: Props) {
  const list = useTracks(props)
  return <>
    <PersonalPicker {...props} {...list} />
    {props.shared && <SharedPicker shared={props.shared} pin={props.pin}
      tracks={list.all?.filter(track => !track.servable && track.burnable) ?? []} />}
  </>
}

function PersonalPicker(props: Props & ReturnType<typeof useTracks>) {
  const { tracks, automatic, retry } = props
  const [preview, showPreview] = useState<Track>()
  const choices = preview && tracks ? [...tracks, preview] : tracks
  const { index, select } = useSelection(props, automatic, choices)
  const selected = choices?.[index]
  const [reload, refresh] = useState(0)
  const [delay, adjust] = useState(0)
  const failed = useCaption(props, reload, delay, selected?.servable ? selected : undefined)
  if (tracks === null && !props.unavailable) return <button onClick={retry}>{s.captionFailed} {s.retry}</button>
  if (!choices) return null
  return <CaptionPicker tracks={choices} video={props.video} pin={props.pin} index={index} failed={failed}
    personal={props.shared?.personal}
    preview={{ client: props.client, id: props.id, apply: (row, blob) => {
      showPreview({ id: 'preview', servable: true, format: 'vtt', preview: blob, language: row.language ?? null,
        title: row.release_name || row.title || row.provider, forced: row.forced, hearing_impaired: row.hearing_impaired })
      props.burn?.()
      select('preview')
    } }}
    delay={delay} adjust={adjust} unavailable={!!props.unavailable}
    select={next => {
      if (failed && next === index) refresh(reload + 1)
      const track = choices[next]
      props.burn?.(track && !track.servable ? track.id : undefined)
      select(track?.id ?? null)
    }} />
}
