import { strings as s } from '../strings.ts'
import type { controls } from './options.ts'
import { Popup } from './Popup.tsx'

interface Props {
  row: ReturnType<typeof controls>[number]
  index: number
  choose: (index: number) => void
}

export function SettingValue({ row, index, choose }: Props) {
  const { items, title, pref } = row
  const value = items[index]?.name
  if (!value || !['subtitles.preferred_language', 'playback.preferred_audio_language'].includes(pref.key)) return <output dir="auto">{value}</output>
  return <Popup label={title} value={value}>{close => {
    const rows = []
    for (let start = 0; start < items.length; start += 4) {
      rows.push(<div key={start} data-row="languages">
        {items.slice(start, start + 4).map(({ name }, offset) => {
          const current = start + offset
          return <button key={current} autofocus={current === index} aria-pressed={current === index}
            onClick={() => { choose(current); close() }}><bdi>{name}</bdi></button>
        })}
      </div>)
    }
    return <div class="panel">
      <div data-row="appearance">
        <button data-dismiss onClick={close}>{s.back}</button>
        <strong>{title}</strong>
      </div>
      {rows}
    </div>
  }}</Popup>
}
