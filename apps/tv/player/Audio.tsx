import { useEffect, useState } from 'preact/hooks'
import type { Playback } from '../api/playback.ts'
import { technical, type Technical } from '../api/technical.ts'
import { Drawer, Choice } from './Drawer.tsx'
import type { useSession } from './session.ts'

type Track = Technical['audio_tracks'][number]
const names: Record<string, string> = { de: 'Ton', ar: 'الصوت', pt: 'Áudio' }
export const audioLabel = () => names[document.documentElement.lang] ?? 'Audio'

export function useAudio(api: Playback, id: string) {
  const [tracks, set] = useState<Track[]>([])
  useEffect(() => {
    let active = true
    void technical(api.client, id).then(info => {
      if (!active || !info.hls_audio_selection) return
      const valid = info.audio_tracks.every(({ track_index: n }) => n != null && Number.isSafeInteger(n) && n >= 0)
      if (valid) set(info.audio_tracks)
    }).catch(() => undefined)
    return () => { active = false }
  }, [api, id])
  return tracks
}

export function Audio({ tracks, session, pin }: {
  tracks: Track[]; session: ReturnType<typeof useSession>; pin: (value: boolean) => void
}) {
  if (tracks.length < 2) return null
  const label = audioLabel()
  const selected = session.audio ?? tracks[0]?.track_index
  const current = tracks.find(track => track.track_index === selected)
  return <Drawer icon="audio" title={label} label={`${label}: ${current?.language || String(selected)}`} pin={pin}>
    {dismiss => tracks.map(({ track_index, language, codec, channels }, i) =>
      <div key={i} data-row="choice">
        <Choice selected={track_index === selected} action={() => {
          session.selectAudio(i ? track_index ?? undefined : undefined)
          dismiss()
        }}>{[String(i + 1), language, codec?.toUpperCase(), channels && `${String(channels)} ch`].filter(Boolean).join(' · ')}</Choice>
      </div>)}
  </Drawer>
}
