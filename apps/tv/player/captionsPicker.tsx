import { useLayoutEffect, useState } from 'preact/hooks'
import type { captionTracks } from '../api/captions.ts'
import { Drawer } from './Drawer.tsx'
import { spanish, strings as s } from '../strings.ts'

type Tracks = Awaited<ReturnType<typeof captionTracks>>

interface Props {
  tracks: Tracks
  index: number
  failed: boolean
  video: HTMLVideoElement
  pin: (open: boolean) => void
  select: (index: number) => void
}

const text = spanish ? {
  size: 'Tamaño del texto', sizes: ['Pequeño', 'Normal', 'Grande'], forced: 'Forzados',
  preview: 'Vista previa',
} : {
  size: 'Text size', sizes: ['Small', 'Medium', 'Large'], forced: 'Forced',
  preview: 'Subtitle preview',
}

function label(track: Tracks[number]) {
  const language = track.language?.trim()
  const title = track.title?.trim()
  return [language, title !== language && title, track.forced && text.forced, track.hearing_impaired && 'SDH']
    .filter(Boolean).join(' · ') || track.format.toUpperCase()
}

function Size({ size, setSize }: { size: number; setSize: (value: number) => void }) {
  return <>
    <div class="caption-preview" data-caption-size={size} aria-hidden="true">{text.preview}</div>
    <h3>{text.size}</h3>
    <div data-row="sizes" role="group" aria-label={text.size}>
      {text.sizes.map((name, i) => <button key={name} aria-pressed={i === size}
        onClick={() => { setSize(i) }}>{name}</button>)}
    </div>
  </>
}

function Choices({ tracks, index, failed, select }: Props) {
  const names = tracks.map(label)
  return <>
    <div data-row="choice">
      <button aria-pressed={index === -1} onClick={() => { select(-1) }}>{s.off}</button>
    </div>
    {names.map((name, i) => <div data-row="choice" key={tracks[i]?.id}>
      <button aria-pressed={index === i} onClick={() => { select(i) }}>
        {name}{names.indexOf(name) !== i && ` · ${String(i + 1)}`}
        {index === i && failed && ` · ${s.retry}`}
      </button>
    </div>)}
  </>
}

export function CaptionPicker(props: Props) {
  const { tracks, index, failed, pin, video } = props
  const [size, setSize] = useState(1)
  useLayoutEffect(() => {
    video.dataset.captionSize = String(size)
    return () => { delete video.dataset.captionSize }
  }, [video, size])
  const selected = tracks[index]
  const name = failed ? s.captionFailed : `${s.captions}: ${selected ? label(selected) : s.off}`
  return <Drawer title={s.captions} label={name} pin={pin} captions>
    {dismiss => <>
      <Size size={size} setSize={setSize} />
      {failed && <p role="alert">{s.captionFailed}</p>}
      <Choices {...props} select={next => { props.select(next); dismiss() }} />
    </>}
  </Drawer>
}
