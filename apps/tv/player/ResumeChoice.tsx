import { useLayoutEffect, useState } from 'preact/hooks'
import { clock, resumePoint } from '../../../packages/playback/index.ts'
import type { Playback } from '../api/playback.ts'
import { Icon } from '../Icon.tsx'
import { PlayerLoader } from '../PlayerLoader.tsx'
import { strings as s } from '../strings.ts'
import type { Selection } from './stream.ts'

interface Props {
  api: Playback
  selection: Selection
  choose: (selection: Selection) => void
  close: () => void
  contrast: boolean
}

// Inspect progress before claiming a launch. Back must leave the other device's writer intact.
export function ResumeChoice({ api, selection, choose, close, contrast }: Props) {
  const [position, set] = useState<number | 'failed'>()
  const [attempt, retry] = useState(0)
  const { id, title } = selection
  useLayoutEffect(() => {
    let active = true
    void api.state(id).then(state => {
      if (!active) return
      const resume = resumePoint(state)
      if (resume) set(resume)
      else choose({ ...selection, mode: 'resume', resume: 0 })
    }, () => { if (active) set('failed') })
    return () => { active = false }
  }, [api, id, attempt])
  useLayoutEffect(() => {
    document.querySelector<HTMLButtonElement>('.finish button')?.focus()
  }, [position])
  return <main class={`player solo${contrast ? ' contrast' : ''}`}>
    <section class="hud"><div class="finish">
      <h1><bdi>{title}</bdi></h1>
      {position === undefined && <PlayerLoader />}
      {position === 'failed' && <p role="alert">{s.failed}</p>}
      <div data-row="controls">
        {typeof position === 'number' && <>
          <button onClick={() => { choose({ ...selection, mode: 'resume', resume: position }) }}>
            <Icon name="play" />{s.resume} · <bdi dir="ltr">{clock(position)}</bdi>
          </button>
          <button onClick={() => { choose({ ...selection, mode: 'restart' }) }}><Icon name="restart" />{s.restart}</button>
        </>}
        {position === 'failed' && <button onClick={() => { set(undefined); retry(attempt + 1) }}>{s.retry}</button>}
        <button onClick={close}>{s.back}</button>
      </div>
    </div></section>
  </main>
}
