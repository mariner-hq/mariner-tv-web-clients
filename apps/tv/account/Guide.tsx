import { localized } from '../language.ts'
import { useState } from 'preact/hooks'
import { setReading } from '../reading.ts'
import { strings as s } from '../strings.ts'
import { together } from '../together.ts'
import { Popup } from './Popup.tsx'
import { labels } from './options.ts'

const translated = localized('tvGuide', { lines: ['TV guide', 'Easy reading', 'This change lasts until you exit.',
    'Move across a row with Left and Right. Back returns to the top menu from a Home row.',
    'During playback, press Up to preview a position and Select to jump. Press Down for audio and subtitles.',
    'Join a room or choose a movie or episode. Everyone needs to be ready before playback starts.'] as const })

export function Guide() {
  const [large, change] = useState(document.documentElement.classList.contains('reading'))
  const [saved, report] = useState(true)
  const [title, reading, temporary, home, playback, party] = translated.lines
  function toggle() {
    report(setReading(!large))
    change(!large)
  }
  return <Popup label={title}>{close => <div class="panel guide">
    <div data-row="guide">
      <button data-dismiss onClick={close}>{s.back}</button>
      <button aria-pressed={large} onClick={toggle}>{reading} · {large ? labels.yes : labels.no}</button>
    </div>
    {!saved && <p role="alert">{temporary}</p>}
    <h2>{s.home}</h2><p>{home}</p>
    <h2>{labels.playback}</h2><p>{playback}</p>
    <h2>{together()}</h2><p>{party}</p>
  </div>}</Popup>
}
