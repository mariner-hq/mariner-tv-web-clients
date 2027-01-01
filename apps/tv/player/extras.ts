import { useEffect, useMemo, useState } from 'preact/hooks'
import type { Playback } from '../api/playback.ts'
import { strings as s } from '../strings.ts'
import type { Selection } from './session.ts'
import { useMarkers } from './Markers.tsx'
import { labels } from './strings.ts'

export function useExtras(api: Playback, id: string, position: number, duration: number) {
  const [episode, setEpisode] = useState<Pick<Selection, 'id' | 'title' | 'season'>>()
  const [previous, setPrevious] = useState<Selection>()
  const mode = api.preferences.resumeMode()
  const following = useMemo(() => episode && { ...episode, mode }, [episode, mode])
  const [settings, setSettings] = useState<Awaited<ReturnType<Playback['preferences']['playback']>>>()
  const markers = useMarkers(api, id, position, duration)
  useEffect(() => {
    let active = true
    void api.preferences.playback().then(data => { if (active) setSettings(data) }).catch(() => undefined)
    void api.adjacent(id, 'previous').then(item => {
      if (active && item?.id && item.id !== id) setPrevious({ id: item.id, title: item.title || labels.previous, mode, season: item.season_id ?? undefined })
    }).catch(() => undefined)
    void api.adjacent(id, 'next').then(item => {
      if (!active || !item?.id || item.id === id) return
      setEpisode({ id: item.id, title: item.title || s.nextEpisode, season: item.season_id ?? undefined })
    }).catch(() => undefined)
    return () => { active = false }
  }, [api, id])
  return { previous, following, ...markers, settings, delay: settings?.delay, target: settings?.finish ?? 'stay' }
}
