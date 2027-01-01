type Field<T> = T | null | undefined
interface Source {
  container?: Field<string>
  video_codec?: Field<string>
  video_profile?: Field<string>
  video_pix_fmt?: Field<string>
  resolution_width?: Field<number>
  resolution_height?: Field<number>
  video_frame_rate?: Field<number>
  dolby_vision_profile?: Field<number>
}

interface Probe {
  probe_state?: Field<string>
  source_hdr?: Field<boolean>
  high_bit_depth?: Field<boolean>
  summary?: Field<Source>
  audio_tracks: { codec?: Field<string>; channels?: Field<number>; track_index?: Field<number> }[]
}

interface NativePlan {
  mode: 'direct' | 'remux'
  container: string
  video: string
  audio: string
  audio_index?: number
}

const audioTypes = new Map([
  ['aac', 'mp4a.40.2'], ['mp3', 'mp4a.40.34'], ['opus', 'opus'], ['vorbis', 'vorbis'],
  ['ac3', 'ac-3'], ['eac3', 'ec-3'],
])

// The probe has no encoded level. Use conservative decoder requirements
// for the frame size and rate, and let actual playback veto the hint.
const videoTypes = new Map([
  ['h264:baseline', ['avc1.420029', 'avc1.420034']],
  ['h264:constrained baseline', ['avc1.42E029', 'avc1.42E034']],
  ['h264:main', ['avc1.4D0029', 'avc1.4D0034']],
  ['h264:high', ['avc1.640029', 'avc1.640034']],
  ['hevc:main', ['hvc1.1.6.L123.B0', 'hvc1.1.6.L153.B0']],
  ['vp9:profile 0', ['vp09.00.41.08', 'vp09.00.51.08']],
  ['av1:main', ['av01.0.09M.08', 'av01.0.13M.08']],
])

function within(value: Field<number>, maximum: number) {
  return value != null && value > 0 && value <= maximum
}

function size(source: Source) {
  const { resolution_width: w, resolution_height: h, video_frame_rate: fps } = source
  if (!within(w, 3840) || !within(h, 2160) || !within(fps, 60)) return
  return within(w, 1920) && within(h, 1080) && within(fps, 30) ? 0 : 1
}

function codecs(source: Source, audio: string) {
  const index = size(source)
  if (index === undefined) return
  const video = source.video_codec?.toLowerCase() ?? ''
  const type = videoTypes.get(`${video}:${source.video_profile?.toLowerCase() ?? ''}`)?.[index]
  const sound = audioTypes.get(audio)
  if (!type || !sound) return
  return { video, suffix: `; codecs="${type},${sound}"` }
}

const containers = new Map([
  ['mp4', 'video/mp4'], ['mov', 'video/mp4'], ['m4v', 'video/mp4'], ['webm', 'video/webm'],
  ['matroska', 'video/x-matroska'], ['mkv', 'video/x-matroska'],
])

function remuxable(tokens: string[], video: string, audio: string, selected: boolean) {
  const mp4 = tokens.includes('mov') || tokens.includes('mp4')
  if (mp4 ? !selected : !tokens.some(t => ['matroska', 'webm', 'avi', 'flv'].includes(t))) return false
  if (video === 'h264') return audio === 'aac' || audio === 'mp3'
  return video === 'hevc' ? audio === 'aac' : audio === 'opus'
}

function stereo(info: Probe, index?: number) {
  const tracks = index === undefined ? info.audio_tracks : info.audio_tracks.filter(t => t.track_index === index)
  const track = tracks[0]
  if (tracks.length !== 1 || !track || ![1, 2].includes(track.channels ?? 0)) return
  return track.codec?.toLowerCase()
}

function standardVideo(info: Probe) {
  const source = info.summary
  if (!source || info.probe_state !== 'ok' || info.source_hdr !== false || info.high_bit_depth !== false) return
  if (source.dolby_vision_profile != null || source.video_pix_fmt !== 'yuv420p') return
  return source
}

function profile(info: Probe, index?: number) {
  const source = standardVideo(info)
  const audio = stereo(info, index)
  if (!audio || !source) return
  const pair = codecs(source, audio)
  if (!pair) return
  const tokens = (source.container ?? '').toLowerCase().split(',').map(t => t.trim())
  return { ...pair, audio, tokens }
}

// Undefined means use HLS. Never infer native support from MSE capabilities.
export function nativePlan(info: Probe, accepts: (mime: string) => boolean, index?: number): NativePlan | undefined {
  const source = profile(info, index)
  if (!source) return
  const { video, suffix, tokens, audio } = source
  if (index === undefined) for (const [container, mime] of containers) {
    if (tokens.includes(container) && accepts(mime + suffix)) return { mode: 'direct', container, video, audio }
  }
  if (remuxable(tokens, video, audio, index !== undefined) && accepts('video/mp4' + suffix)) {
    return { mode: 'remux', container: 'mp4', video, audio, ...index !== undefined && { audio_index: index } }
  }
  return undefined
}
