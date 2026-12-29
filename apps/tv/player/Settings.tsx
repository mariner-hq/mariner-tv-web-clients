import { useState } from 'preact/hooks'
import { Choice, Drawer } from './Drawer.tsx'
import type { Quality } from './hls.ts'
import { labels } from './strings.ts'

interface PickerProps {
  icon: 'speed' | 'quality'
  title: string
  value: string
  choices: { name: string; index: number }[]
  selected: number
  select: (index: number) => void
  pin: (open: boolean) => void
}

function Picker({ icon, title, value, choices, selected, select, pin }: PickerProps) {
  return <Drawer icon={icon} title={title} label={`${title}: ${value}`} pin={pin}>
    {dismiss => choices.map(({ index, name }) => <div data-row="choice" key={index}>
      <Choice selected={selected === index} action={() => { select(index); dismiss() }}>{name}</Choice>
    </div>)}
  </Drawer>
}

type Props = Pick<PickerProps, 'pin'>

export function QualityPicker({ quality, pin }: Props & { quality: Quality }) {
  const { levels, selected, playing, select } = quality
  const manual = levels.find(level => level.index === selected)
  const current = levels.find(level => level.index === playing)
  const auto = current ? `${labels.auto} · ${current.name}` : labels.auto
  const choices = [{ index: -1, name: labels.auto }, ...levels.slice().reverse()]
  return <Picker icon="quality" title={labels.quality} value={manual?.name ?? auto} choices={choices}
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
    <Picker icon="speed" title={labels.speed} value={speed(rate)} choices={rates} selected={rate} select={choose} pin={pin} />
    {error && <span role="alert">{labels.rateError}</span>}
  </>
}
