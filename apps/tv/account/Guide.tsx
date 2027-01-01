import { localized } from '../language.ts'
import en from './en.json' with { type: 'json' }
import { useState } from 'preact/hooks'
import { setReading } from '../reading.ts'
import { strings as s } from '../strings.ts'
import { together } from '../together.ts'
import { Popup } from './Popup.tsx'
import { labels } from './options.ts'

const translated = localized('tvGuide', en.tvGuide)

export function Guide() {
  const [large, change] = useState(document.documentElement.classList.contains('reading'))
  const [saved, report] = useState(true)
  const { title, reading, temporary, home, playback, party } = translated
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
