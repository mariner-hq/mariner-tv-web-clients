import { useLayoutEffect, useState } from 'preact/hooks'
import { technical, type Technical } from '../api/technical.ts'
import { strings as s } from '../strings.ts'
import { Synopsis } from './Synopsis.tsx'
import type { Viewer } from './viewer.ts'

const titles: Record<string, string> = {
  en: 'Media info', es: 'Información técnica', de: 'Mediendaten', fr: 'Infos techniques', pt: 'Dados técnicos', ar: 'معلومات الوسائط',
}

function videoInfo(summary: Technical['summary'], hdr: Technical['source_hdr']) {
  if (!summary) return ''
  const { resolution_width: width, resolution_height: height, video_frame_rate: fps } = summary
  return [
    summary.container?.toUpperCase(), width && height && `${String(width)} × ${String(height)}`,
    summary.video_codec?.toUpperCase(), summary.video_profile, fps && `${String(fps)} fps`,
    summary.dolby_vision_profile != null ? 'Dolby Vision' : hdr && 'HDR',
  ].filter(Boolean).join(' · ')
}

function describe({ summary, audio_tracks, subtitle_tracks, source_hdr }: Technical) {
  const video = videoInfo(summary, source_hdr)
  const audio = audio_tracks.map(track => [
    track.language, track.codec?.toUpperCase(), track.channels && `${String(track.channels)} ch`,
  ].filter(Boolean).join(' · '))
  const subs = subtitle_tracks?.map(track => track.language || track.format).filter(Boolean).join(', ')
  return [video, ...audio, subs && `${s.captions}: ${subs}`].filter(Boolean).join('\n') || s.empty
}

interface Props { viewer: Viewer; id: string }

function Source({ viewer, id }: Props) {
  const [text, set] = useState(s.loading)
  useLayoutEffect(() => {
    let active = true
    void technical(viewer.media.client, id).then(describe).catch(() => s.failed).then(result => { if (active) set(result) })
    return () => { active = false }
  }, [viewer, id])
  return <span role="status">{text}</span>
}

export function MediaInfo(props: Props) {
  const title = titles[document.documentElement.lang] ?? 'Media info'
  return <Synopsis title={title} label={title}><Source {...props} /></Synopsis>
}
