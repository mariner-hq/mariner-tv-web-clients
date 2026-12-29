import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'
import type { Quality } from './hls.ts'
import { labels } from './strings.ts'

interface PickerProps {
  title: string
  value: string
  choices: { name: string; index: number }[]
  selected: number
  select: (index: number) => void
  pin: (open: boolean) => void
}

function Picker({ title, value, choices, selected, select, pin }: PickerProps) {
  const [open, show] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const dismiss = () => {
    show(false)
    trigger.current?.focus()
  }
  useLayoutEffect(() => {
    if (!open) return
    pin(true)
    panel.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
    const back = (event: KeyboardEvent) => {
      if (![27, 461, 10009].includes(remoteCode(event))) return
      event.preventDefault()
      event.stopImmediatePropagation()
      dismiss()
    }
    document.addEventListener('keydown', back, true)
    return () => {
      pin(false)
      document.removeEventListener('keydown', back, true)
    }
  }, [open, pin])
  return <>
    <button ref={trigger} aria-haspopup="dialog" aria-expanded={open} onClick={() => { show(true) }}>
      {title}: {value}
    </button>
    {open && <div class="picker" role="dialog" aria-modal="true" aria-label={title} ref={panel}>
      <div class="choices" onFocusIn={event => {
        const list = event.currentTarget
        const item = event.target
        if (!(item instanceof HTMLElement)) return
        const margin = item.offsetHeight / 3
        const bottom = item.offsetTop + item.offsetHeight + margin
        if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
        else if (item.offsetTop < list.scrollTop + margin) list.scrollTop = item.offsetTop - margin
      }}>
        <h2>{title}</h2>
        {choices.map(({ index, name }) => <div data-row="choice" key={index}>
          <button aria-pressed={selected === index} onClick={() => { select(index); dismiss() }}>{name}</button>
        </div>)}
        <div data-row="dismiss"><button onClick={dismiss}>{s.back}</button></div>
      </div>
    </div>}
  </>
}

type Props = Pick<PickerProps, 'pin'>

export function QualityPicker({ quality, pin }: Props & { quality: Quality }) {
  const { levels, selected, playing, select } = quality
  const manual = levels.find(level => level.index === selected)
  const current = levels.find(level => level.index === playing)
  const auto = current ? `${labels.auto} · ${current.name}` : labels.auto
  const choices = [{ index: -1, name: labels.auto }, ...levels.slice().reverse()]
  return <Picker title={labels.quality} value={manual?.name ?? auto} choices={choices}
    selected={manual?.index ?? -1} select={select} pin={pin} />
}

const speed = (rate: number) => `${String(rate)}×`
const rates = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(index => ({ index, name: speed(index) }))

export function SpeedPicker({ video, pin }: Props & { video: HTMLVideoElement }) {
  const [rate, setRate] = useState(video.playbackRate)
  const [error, fail] = useState(false)
  function choose(value: number) {
    try {
      video.playbackRate = value
      video.defaultPlaybackRate = video.playbackRate
      fail(video.playbackRate !== value)
    } catch {
      fail(true)
    }
    setRate(video.playbackRate)
  }
  return <>
    <Picker title={labels.speed} value={speed(rate)} choices={rates} selected={rate} select={choose} pin={pin} />
    {error && <span role="alert">{labels.rateError}</span>}
  </>
}
