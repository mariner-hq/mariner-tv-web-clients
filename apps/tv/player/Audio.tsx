import { useLayoutEffect, useState } from 'preact/hooks'
import type { Playback } from '../api/playback.ts'
import { technical, type Technical } from '../api/technical.ts'
import { Drawer, Choice } from './Drawer.tsx'
import type { useSession } from './session.ts'
import { labels } from './strings.ts'

type Track = Technical['audio_tracks'][number]
const names: Record<string, string> = { de: 'Ton', ar: 'الصوت', pt: 'Áudio' }
export const audioLabel = () => names[document.documentElement.lang] ?? 'Audio'

function languageName(code: Track['language']) {
  if (!code || typeof Intl.DisplayNames !== 'function') return
  try { return new Intl.DisplayNames(document.documentElement.lang, { type: 'language', fallback: 'none' }).of(code) }
  catch { return undefined }
}

export function useAudio(api: Playback, id: string) {
  const [tracks, set] = useState<Track[]>([])
  useLayoutEffect(() => technical(api.client, id, info => {
    if (!info?.hls_audio_selection) return
    const valid = info.audio_tracks.every(({ track_index: n }) => n != null && Number.isSafeInteger(n) && n >= 0)
    if (valid) set(info.audio_tracks)
  }), [api, id])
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
    {dismiss => tracks.map(({ track_index, language, title, commentary, visual_impaired, is_default, codec, channels }, i) =>
      <div key={i} data-row="choice">
        <Choice selected={track_index === selected} action={() => {
          if (selected !== track_index) session.selectAudio(track_index ?? undefined)
          dismiss()
        }}>{[String(i + 1), language, title, commentary && labels.commentary, visual_impaired && labels.description,
          is_default && labels.standard, codec?.toUpperCase(), channels && `${String(channels)} ch`,
          languageName(language)].filter(Boolean).join(' · ')}</Choice>
      </div>)}
  </Drawer>
}
