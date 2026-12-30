import { useLayoutEffect, useState } from 'preact/hooks'
import { technical, type Technical } from '../api/technical.ts'
import { strings as s } from '../strings.ts'
import { subtitleLabel } from '../subtitleLabel.ts'
import type { Viewer } from './viewer.ts'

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
  const subs = subtitle_tracks?.map(track => subtitleLabel(track, track.format?.toUpperCase())).filter(Boolean) ?? []
  return [video, ...audio, subs.length && s.captions, ...subs].filter(Boolean).join('\n') || s.empty
}

interface Props { viewer: Viewer; id: string }

export function MediaInfo({ viewer, id }: Props) {
  const [text, set] = useState(s.loading)
  useLayoutEffect(() => technical(viewer.media.client, id, info => {
    if (!info) set(s.failed)
    else if (info.probe_state === 'pending' || info.probe_state === 'failed') set(s.unavailable)
    else set(describe(info))
  }), [viewer, id])
  return <span role="status">{text.split('\n').map(line => <span class="source-line">{line}</span>)}</span>
}
