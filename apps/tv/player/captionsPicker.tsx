import { useLayoutEffect, useState } from 'preact/hooks'
import type { captionTracks } from '../api/captions.ts'
import { Choice, Drawer } from './Drawer.tsx'
import { strings as s } from '../strings.ts'
import { localized } from '../language.ts'
import { Providers, type Preview } from './Providers.tsx'

type Tracks = Awaited<ReturnType<typeof captionTracks>>

interface Props {
  preview: Preview
  tracks: Tracks
  index: number
  failed: boolean
  unavailable: boolean
  video: HTMLVideoElement
  pin: (open: boolean) => void
  select: (index: number) => void
  delay: number
  adjust: (value: number) => void
}

const text = localized('captions', {
  timing: 'Retardo (s)', style: 'Estilo', styles: ['Original', 'Blanco', 'Amarillo'],
  size: 'Tamaño del texto', sizes: ['Pequeño', 'Normal', 'Grande'], forced: 'Forzados',
  preview: 'Vista previa', bitmap: 'Incrustados',
}, {
  timing: 'Delay (s)', style: 'Style', styles: ['Original', 'White', 'Yellow'],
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

function useAppearance(video: HTMLVideoElement) {
  const [size, setSize] = useState(1)
  const [style, setStyle] = useState(0)
  useLayoutEffect(() => {
    video.dataset.captionSize = String(size)
    video.dataset.captionStyle = String(style)
    return () => { delete video.dataset.captionSize; delete video.dataset.captionStyle }
  }, [video, size, style])
  return { size, setSize, style, setStyle }
}

function Appearance({ size, setSize, style, setStyle, delay, adjust }: ReturnType<typeof useAppearance> & Pick<Props, 'delay' | 'adjust'>) {
  return <>
    <div class="caption-preview" data-caption-size={size} data-caption-style={style} aria-hidden="true">{text.preview}</div>
    <h3>{text.size}</h3>
    <div data-row="sizes" role="group" aria-label={text.size}>
      {text.sizes.map((name, i) => <Choice key={name} selected={i === size}
        action={() => { setSize(i) }}>{name}</Choice>)}
    </div>
    <h3>{text.style}</h3>
    <div data-row="sizes" role="group" aria-label={text.style}>
      {text.styles.map((name, i) => <Choice key={name} selected={i === style}
        action={() => { setStyle(i) }}>{name}</Choice>)}
    </div>
    <h3>{text.timing} · <output aria-live="polite" dir="ltr">{delay.toFixed(2)}</output></h3>
    <div data-row="sizes" role="group" aria-label={text.timing} dir="ltr">
      <button onClick={() => { adjust(Math.max(-10, delay - .25)) }}>−0.25</button>
      <button onClick={() => { adjust(0) }}>0</button>
      <button onClick={() => { adjust(Math.min(10, delay + .25)) }}>+0.25</button>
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
  const appearance = useAppearance(video)
  if (props.unavailable) return null
  const selected = tracks[index]
  const name = failed ? s.captionFailed : `${s.captions}: ${selected ? label(selected) : s.off}`
  return <Drawer title={s.captions} label={name} pin={pin} icon="captions">
    {dismiss => <>
      {failed && <p role="alert">{s.captionFailed}</p>}
      <Choices {...props} select={next => { props.select(next); dismiss() }} />
      <Providers {...props.preview} forced={text.forced} apply={(row, blob) => {
        props.preview.apply(row, blob)
        dismiss()
      }} />
      {(!selected || selected.servable) && <Appearance {...appearance} delay={props.delay} adjust={props.adjust} />}
    </>}
  </Drawer>
}
