import assert from 'node:assert/strict'
import { test } from 'node:test'
import { film, mp4 } from '../testing/delivery.ts'
import { nativePlan } from './index.ts'

await test('an absolute track selection requires a compatible remux, even for MP4', () => {
  const info = film({}, { audio_tracks: [
    { track_index: 2, codec: 'dts', channels: 6 }, { track_index: 7, codec: 'aac', channels: 2 },
  ] })
  assert.equal(nativePlan(info, mp4), undefined)
  assert.equal(nativePlan(info, mp4, 2), undefined)
  assert.equal(nativePlan(info, mp4, 1), undefined)
  assert.deepEqual(nativePlan(info, mp4, 7), { mode: 'remux', container: 'mp4', video: 'h264', audio: 'aac', audio_index: 7 })
})

await test('probe native video and audio together, including the frame size requirement', () => {
  assert.deepEqual(nativePlan(film(), mime => mime === 'video/mp4; codecs="avc1.640029,mp4a.40.2"'),
    { mode: 'direct', container: 'mp4', video: 'h264', audio: 'aac' })
  const uhd = film({ video_codec: 'hevc', video_profile: 'Main', resolution_width: 3840, resolution_height: 2160 })
  assert.equal(nativePlan(uhd, mime => mime.includes('L153'))?.mode, 'direct')
  assert.equal(nativePlan(film({ container: 'matroska' }), mime => mime.startsWith('video/x-matroska'))?.mode, 'direct')
  assert.equal(nativePlan(film({ container: 'webm', video_codec: 'vp9', video_profile: 'Profile 0' },
    { audio_tracks: [{ codec: 'opus', channels: 2 }] }), mime => mime.startsWith('video/webm'))?.mode, 'direct')
})

await test('a container gap can use MP4 stream copy only for compatible pairs', () => {
  for (const [video_codec, video_profile, codec] of [
    ['h264', 'Main', 'mp3'], ['hevc', 'Main', 'aac'], ['av1', 'Main', 'opus'], ['vp9', 'Profile 0', 'opus'],
  ] as const) {
    const info = film({ container: 'Matroska, webm', video_codec, video_profile }, { audio_tracks: [{ codec, channels: 2 }] })
    assert.deepEqual(nativePlan(info, mp4), { mode: 'remux', container: 'mp4', video: video_codec, audio: codec })
  }
  assert.equal(nativePlan(film({ container: 'avi' }, { audio_tracks: [{ codec: 'ac3', channels: 2 }] }), mp4), undefined)
  assert.equal(nativePlan(film({ container: 'mov,matroska' }), () => false), undefined)
  assert.equal(nativePlan(film({ container: 'avi' }), () => false), undefined)
})

await test('uncertain, unsupported and HDR sources stay on HLS', () => {
  for (const info of [
    film({}, { probe_state: 'pending' }), film({}, { summary: null }), film({}, { source_hdr: true }),
    film({}, { high_bit_depth: true }), film({ dolby_vision_profile: 5 }), film({ video_pix_fmt: 'yuv444p' }),
    film({ resolution_width: 7680 }), film({ video_frame_rate: 120 }), film({ video_profile: null }),
    film({ container: null }), film({ video_codec: null }), film({}, { audio_tracks: [] }),
    film({}, { audio_tracks: [{}, {}] }), film({}, { audio_tracks: [{ codec: 'aac', channels: 6 }] }),
    film({}, { audio_tracks: [{ codec: 'dts', channels: 2 }] }),
  ]) assert.equal(nativePlan(info, () => true), undefined)
})
