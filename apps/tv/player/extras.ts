import { useEffect, useMemo, useState } from 'preact/hooks'
import type { Playback } from '../api/playback.ts'
import { strings as s } from '../strings.ts'
import type { Selection } from './session.ts'
import { useMarkers } from './Markers.tsx'

export function useExtras(api: Playback, id: string, position: number, duration: number) {
  const [episode, setEpisode] = useState<Pick<Selection, 'id' | 'title'>>()
  const restart = api.preferences.restart()
  const following = useMemo(() => episode && { ...episode, restart }, [episode, restart])
  const [settings, setSettings] = useState<Awaited<ReturnType<Playback['preferences']['playback']>>>()
  const markers = useMarkers(api, id, position, duration)
  useEffect(() => {
    let active = true
    void api.preferences.playback().then(data => { if (active) setSettings(data) }).catch(() => undefined)
    void api.next(id).then(item => {
      if (!active || !item?.id || item.id === id) return
      setEpisode({ id: item.id, title: item.title || s.nextEpisode })
    }).catch(() => undefined)
    return () => { active = false }
  }, [api, id])
  return { following, ...markers, settings, delay: settings?.delay, target: settings?.finish ?? 'stay' }
}
