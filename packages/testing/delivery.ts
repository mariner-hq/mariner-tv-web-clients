import type { nativePlan } from '../delivery/index.ts'

export const mp4 = (type: string) => type.startsWith('video/mp4')
type Probe = Parameters<typeof nativePlan>[0]
export function film(summary: Partial<NonNullable<Probe['summary']>> = {}, overrides: Partial<Probe> = {}): Probe {
  return {
    probe_state: 'ok', source_hdr: false, high_bit_depth: false, audio_tracks: [{ codec: 'aac', channels: 2 }],
    summary: { container: 'mov,mp4', video_codec: 'h264', video_profile: 'High', video_pix_fmt: 'yuv420p',
      resolution_width: 1920, resolution_height: 1080, video_frame_rate: 24, ...summary },
    ...overrides,
  }
}
