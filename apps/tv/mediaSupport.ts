// Probe the same Media Source implementation as the HLS engine. These are
// container/codec declarations, not evidence of hardware decoding or HDR.
interface Host {
  MediaSource?: typeof MediaSource
  ManagedMediaSource?: typeof MediaSource
  WebKitMediaSource?: typeof MediaSource
}

function accepts(type: string) {
  const host: Host = window
  const source = host.ManagedMediaSource ?? host.MediaSource ?? host.WebKitMediaSource
  try {
    return !!source?.isTypeSupported(type)
  } catch {
    return false
  }
}

export function baseline() {
  return accepts('video/mp4; codecs="avc1.42E01E,mp4a.40.2"')
}

export function videoFormats() {
  return [
    ['H.264', baseline() || accepts('video/mp4; codecs="avc1.42E01E"')],
    ['HEVC', accepts('video/mp4; codecs="hvc1.1.6.L93.B0"') || accepts('video/mp4; codecs="hev1.1.6.L93.B0"')],
    ['VP9', accepts('video/mp4; codecs="vp09.00.50.08"')],
    ['AV1', accepts('video/mp4; codecs="av01.0.01M.08"')],
  ] as const
}

export function audioFormats() {
  return [
    ['AAC', baseline() || accepts('audio/mp4; codecs="mp4a.40.2"')],
    ['AC-3', accepts('audio/mp4; codecs="ac-3"')],
    ['E-AC-3', accepts('audio/mp4; codecs="ec-3"')],
  ] as const
}
