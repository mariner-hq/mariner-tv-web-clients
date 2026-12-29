import { useLayoutEffect, useState } from 'preact/hooks'
import type { captionTracks } from '../api/captions.ts'
import { Choice, Drawer } from './Drawer.tsx'
import { strings as s } from '../strings.ts'
import { localized } from '../language.ts'

type Tracks = Awaited<ReturnType<typeof captionTracks>>

interface Props {
  tracks: Tracks
  index: number
  failed: boolean
  video: HTMLVideoElement
  pin: (open: boolean) => void
  select: (index: number) => void
}

const text = localized('captions', {
  size: 'Tamaño del texto', sizes: ['Pequeño', 'Normal', 'Grande'], forced: 'Forzados',
  preview: 'Vista previa', bitmap: 'Incrustados',
}, {
  size: 'Text size', sizes: ['Small', 'Medium', 'Large'], forced: 'Forced',
  preview: 'Subtitle preview', bitmap: 'Burned in',
})

function label(track: Tracks[number]) {
  const language = track.language?.trim()
  const title = track.title?.trim()
  return [language, title !== language && title, track.forced && text.forced, track.hearing_impaired && 'SDH',
    !track.servable && text.bitmap]
    .filter(Boolean).join(' · ') || track.format.toUpperCase()
}

function Size({ size, setSize }: { size: number; setSize: (value: number) => void }) {
  return <>
    <div class="caption-preview" data-caption-size={size} aria-hidden="true">{text.preview}</div>
    <h3>{text.size}</h3>
    <div data-row="sizes" role="group" aria-label={text.size}>
      {text.sizes.map((name, i) => <Choice key={name} selected={i === size}
        action={() => { setSize(i) }}>{name}</Choice>)}
    </div>
  </>
}

function Choices({ tracks, index, failed, select }: Props) {
  const names = tracks.map(label)
  return <>
    <div data-row="choice">
      <Choice selected={index === -1} action={() => { select(-1) }}>{s.off}</Choice>
    </div>
    {names.map((name, i) => <div data-row="choice" key={tracks[i]?.id}>
      <Choice selected={index === i} action={() => { select(i) }}>
        {name}{names.indexOf(name) !== i && ` · ${String(i + 1)}`}
        {index === i && failed && ` · ${s.retry}`}
      </Choice>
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
  return <Drawer title={s.captions} label={name} pin={pin} icon="captions">
    {dismiss => <>
      {(!selected || selected.servable) && <Size size={size} setSize={setSize} />}
      {failed && <p role="alert">{s.captionFailed}</p>}
      <Choices {...props} select={next => { props.select(next); dismiss() }} />
    </>}
  </Drawer>
}
