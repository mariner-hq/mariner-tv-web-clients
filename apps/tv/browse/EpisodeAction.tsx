import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { suggestedEpisode } from '../../../packages/home/index.ts'
import { strings as s } from '../strings.ts'
import { focusControl } from '../remote.ts'
import { itemCard, type Card, type View } from './cards.ts'
import type { Navigation } from './navigation.ts'
import type { Viewer } from './viewer.ts'

interface Props { viewer: Viewer; nav: Navigation; view: View }

export function EpisodeAction({ viewer, nav, view }: Props) {
  const [suggestion, set] = useState<Card>()
  const control = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (nav.current.focus?.item === 'episode' && document.activeElement?.getAttribute('data-key') === 'save') {
      focusControl(control.current)
    }
  }, [suggestion])
  useEffect(() => {
    const seasons = view.seasons
    if (!seasons?.length) return
    let active = true
    void viewer.media.saved().then(viewer.catalog.home).then(feed => {
      const item = suggestedEpisode(feed, seasons)
      if (active) set(item && itemCard(item))
    }).catch(() => undefined)
    return () => { active = false }
  }, [viewer, view])
  const episode = suggestion ?? view.firstEpisode
  if (!episode) return null
  const { title, id } = episode
  const label = episode.fraction ? s.resume : s.play
  return <button ref={control} class="play" data-key="episode" onClick={() => { nav.launch({ id, title, restart: false }) }}>
    {label} · {title}
  </button>
}
