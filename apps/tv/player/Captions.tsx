import { useLayoutEffect, useState } from 'preact/hooks'
import { captionBlob, captionTracks } from '../api/captions.ts'
import type { transport } from '../api/transport.ts'
import { strings as s } from '../strings.ts'

interface Props {
  client: ReturnType<typeof transport>
  id: string
  video: HTMLVideoElement
  anchor: number
}

type Tracks = Awaited<ReturnType<typeof captionTracks>>

function show(track: TextTrack, anchor: number) {
  // Changing times can reorder the live cue list.
  if (anchor && track.cues) {
    for (const cue of Array.from(track.cues)) {
      if (cue.endTime <= anchor) track.removeCue(cue)
      else {
        cue.startTime = Math.max(0, cue.startTime - anchor)
        cue.endTime -= anchor
      }
    }
  }
  track.mode = 'showing'
}

function useCaption({ client, id, video, anchor }: Props, selected?: Tracks[number]) {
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
  }, [client, id, selected])

  useLayoutEffect(() => {
    if (!source || source.track !== selected || failed) return
    const element = document.createElement('track')
    const url = URL.createObjectURL(source.blob)
    element.kind = 'subtitles'
    element.srclang = selected.language || 'und'
    element.onload = () => { show(element.track, anchor) }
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
  }, [video, anchor, source, selected, failed])
  return failed
}

function captionLabel(track: Tracks[number] | undefined, index: number, count: number) {
  if (!track) return s.off
  const name = track.title || track.language || track.format
  return count > 1 ? `${name} (${String(index + 1)}/${String(count)})` : name
}

export function Captions(props: Props) {
  const { client, id } = props
  const [list, setList] = useState<{ client: Props['client']; id: string; tracks: Tracks | null }>()
  const [attempt, retry] = useState(0)
  const [index, select] = useState(-1)
  useLayoutEffect(() => {
    let active = true
    select(-1)
    void captionTracks(client, id).then(tracks => {
      if (active) setList({ client, id, tracks })
    }, () => { if (active) setList({ client, id, tracks: null }) })
    return () => { active = false }
  }, [client, id, attempt])
  const tracks = list?.client === client && list.id === id ? list.tracks : undefined
  const selected = tracks?.[index]
  const failed = useCaption(props, selected)
  if (tracks === null) return <button onClick={() => { retry(attempt + 1) }}>{s.captionFailed} {s.retry}</button>
  if (!tracks?.length) return null
  const label = captionLabel(selected, index, tracks.length)
  return <button onClick={() => { select(index + 1 < tracks.length ? index + 1 : -1) }}>
    {failed ? s.captionFailed : `${s.captions}: ${label}`}
  </button>
}
