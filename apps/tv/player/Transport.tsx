import { Icon } from '../Icon.tsx'
import type { SharedMedia } from '../api/playback.ts'
import { Preview } from './Preview.tsx'
import { useMemo, useRef, useState } from 'preact/hooks'
import { clock } from '../../../packages/playback/index.ts'
import { remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'
import { labels } from './strings.ts'
import { chapterAt, chapterName, type Marker } from './Markers.tsx'

interface Props {
  icon: 'play' | 'pause' | 'rewind' | 'forward' | 'previous' | 'next' | 'stop'
  label: string
  detail?: string
  action: () => void
}

export function Transport({ icon, label, action, detail }: Props) {
  return <button class="transport" aria-label={label} aria-description={detail} onClick={action}>
    <Icon name={icon} />
    {(icon === 'rewind' || icon === 'forward') && <b aria-hidden="true">10</b>}
    <span>{label}</span>
    {detail && <strong dir="auto">{detail}</strong>}
  </button>
}

interface TimelineProps {
  api: SharedMedia
  id: string
  position: number
  duration: number
  chapters: Marker[]
  seek: (time: number) => void
  scrub: (active: boolean) => void
}

function controls() {
  document.querySelector<HTMLButtonElement>('.hud [data-row=controls] button')?.focus()
}

function chapterTicks(chapters: Marker[], duration: number) {
  let last = 0
  return chapters.map(({ start_seconds }, index) => {
    const percent = start_seconds * 100 / duration
    if (percent - last < 1 || percent > 99) return null
    last = percent
    return <i key={index} style={{ left: `${String(percent)}%` }} />
  })
}

export function Timeline({ position, duration, chapters, seek, scrub, api, id }: TimelineProps) {
  const [preview, show] = useState<number>()
  const [focused, focus] = useState(false)
  const repeats = useRef(0)
  const ticks = useMemo(() => chapterTicks(chapters, duration), [chapters, duration])
  const time = preview ?? position
  const chapter = focused ? chapterName(chapters, chapterAt(chapters, time)) : ''
  const value = chapter ? `${clock(time)} · ${chapter}` : clock(time)
  function commit() {
    if (preview !== undefined && preview !== position) seek(preview)
    controls()
  }
  function key(event: KeyboardEvent) {
    const code = remoteCode(event)
    if (![13, 27, 461, 10009, 37, 39].includes(code)) return
    event.preventDefault()
    if (code === 13) commit()
    else if (code !== 37 && code !== 39) controls()
    else {
      repeats.current = event.repeat ? repeats.current + 1 : 0
      const step = repeats.current < 5 ? Math.max(1, Math.min(10, Math.round(duration / 120))) : Math.ceil(duration / 60)
      show(Math.max(0, Math.min(duration, Math.round(time) + (code === 37 ? -step : step))))
    }
  }
  return <>
    <Preview api={api} id={id} time={focused ? time : undefined} />
    {focused && <>
      <div class="seek-preview">{value} · −{clock(duration - time)}</div>
      <p class="seek-hint" id="seek-guide">{labels.seek}</p>
    </>}
    <div class="timeline" data-row="timeline">{clock(time)}
      <div>
        <div class="played" style={{ width: `${String(duration ? Math.min(100, time * 100 / duration) : 0)}%` }} />
        {ticks}
        <input type="range" min={0} max={duration || 1} step="any" disabled={!duration}
          aria-label={s.seek} aria-valuetext={value} aria-describedby={focused ? 'seek-guide' : undefined}
          value={time} onInput={event => { show(event.currentTarget.valueAsNumber) }}
          onFocus={() => { scrub(true); focus(true) }} onBlur={() => { scrub(false); focus(false); show(undefined) }}
          onMouseUp={commit} onKeyDown={key} />
      </div>{clock(duration)}
    </div>
  </>
}
