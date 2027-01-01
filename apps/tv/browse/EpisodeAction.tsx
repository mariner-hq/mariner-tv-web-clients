import { useLayoutEffect, useState } from 'preact/hooks'
import { episodeAction } from './episode.ts'
import { useWake } from './useWake.ts'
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
  const wake = useWake(true, viewer)
  useLayoutEffect(() => {
    if (!episode && document.activeElement === document.body) focusControl(document.querySelector<HTMLElement>('[data-key=save]'))
  }, [episode])
  useLayoutEffect(() => {
    const seasons = view.seasons
    if (!seasons?.length) return
    let active = true
    set('loading')
    void episodeAction(viewer, view, () => active).then(item => {
      if (active) set(item)
    }, () => { if (active) set('failed') })
    return () => { active = false }
  }, [viewer, view, attempt, wake])
  if (!episode || !view.seasons?.length) return null
  if (typeof episode === 'string') return <button data-key="episode" aria-busy={episode === 'loading'}
    onClick={() => {
      if (episode === 'failed') { set('loading'); retry(attempt + 1) }
    }}>{episode === 'loading' ? s.loading : `${s.findEpisode} · ${s.retry}`}</button>
  const { title, id, episodeSeason: season } = episode
  const mode = viewer.media.preferences.resumeMode()
  const label = episode.fraction && mode !== 'ask' ? s[mode] : s.play
  return <button class="play" data-key="episode" onClick={() => { nav.launch({ id, title, mode, season }) }}>
    <Icon name="play" />{label} · {title}
  </button>
}
