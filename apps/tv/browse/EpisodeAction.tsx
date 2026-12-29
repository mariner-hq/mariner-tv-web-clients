import { useEffect, useLayoutEffect, useState } from 'preact/hooks'
import { episodeAction } from './episode.ts'
import { strings as s } from '../strings.ts'
import { Icon } from '../Icon.tsx'
import { focusControl } from '../remote.ts'
import type { Card, View } from './cards.ts'
import type { Navigation } from './navigation.ts'
import type { Viewer } from './viewer.ts'

interface Props { viewer: Viewer; nav: Navigation; view: View }

export function EpisodeAction({ viewer, nav, view }: Props) {
  const [episode, set] = useState<Card | 'loading' | 'failed' | undefined>('loading')
  const [attempt, retry] = useState(0)
  useLayoutEffect(() => {
    if (!episode && document.activeElement === document.body) focusControl(document.querySelector<HTMLElement>('[data-key=save]'))
  }, [episode])
  useEffect(() => {
    const seasons = view.seasons
    if (!seasons?.length) return
    let active = true
    void episodeAction(viewer, view, () => active).then(item => {
      if (active) set(item)
    }, () => { if (active) set('failed') })
    return () => { active = false }
  }, [viewer, view, attempt])
  if (!episode || !view.seasons?.length) return null
  if (typeof episode === 'string') return <button data-key="episode" aria-busy={episode === 'loading'}
    onClick={() => {
      if (episode === 'failed') { set('loading'); retry(attempt + 1) }
    }}>{episode === 'loading' ? s.loading : `${s.findEpisode} · ${s.retry}`}</button>
  const { title, id } = episode
  const restart = !!episode.fraction && viewer.media.preferences.restart()
  const label = restart ? s.restart : episode.fraction ? s.resume : s.play
  return <button class="play" data-key="episode" onClick={() => { nav.launch({ id, title, restart }) }}>
    <Icon name="play" />{label} · {title}
  </button>
}
