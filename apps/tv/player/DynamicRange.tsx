import { useLayoutEffect, useState } from 'preact/hooks'
import { technical } from '../api/technical.ts'
import type { Playback } from '../api/playback.ts'
import { strings as s } from '../strings.ts'
import type { useSession } from './session.ts'

// HLS uses MPEG-TS here. AV1 support in an MP4 probe cannot establish
// support for AV1 in the transport stream demuxer.
function supportsHdr() {
  try {
    const high = matchMedia('(video-dynamic-range: high)').matches || matchMedia('(dynamic-range: high)').matches
    return high && ['hvc1', 'hev1'].some(codec =>
      MediaSource.isTypeSupported(`video/mp4; codecs="${codec}.2.4.L153.B0"`))
  } catch {
    return false
  }
}

function delivered(mode?: string | null) {
  if (mode === 'hdr10' || mode === 'hlg') return mode.toUpperCase()
  if (mode === 'sdr' || mode === 'sdr_tone_mapped') return 'SDR'
  return mode === 'sdr10' ? 'SDR10' : s.unavailable
}

export function DynamicRange({ client, id, session }: {
  client: Playback['client']; id: string; session: ReturnType<typeof useSession>
}) {
  const [available, set] = useState(false)
  useLayoutEffect(() => {
    if (!supportsHdr()) return
    return technical(client, id, info => {
      set(!!info?.source_hdr && !!info.hdr_output_available && info.hdr_output_codec === 'hevc')
    })
  }, [client, id])
  if (!available && !session.hdr) return null
  return <button aria-pressed={session.hdr} onClick={session.toggleHdr}>
    HDR: {session.hdr ? session.stream ? delivered(session.stream.delivered_mode) : s.loading : s.off}
  </button>
}
