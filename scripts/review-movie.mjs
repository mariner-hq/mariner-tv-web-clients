import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { argv } from 'node:process'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const title = 'Beacon Passage'
const movie = `${title}.mp4`
const seconds = 180
const fps = 24
const lines = [
  'Waves lap against the rocks.', 'The beacon glows above the bay.',
  'The red sail catches the light.', 'The boat glides towards the sun.',
  'The sail passes across the reflection.', 'Sunlight ripples on the water.',
  'The beacon marks the western shore.', 'The boat draws closer to the rocks.',
  'The sky brightens over the bay.',
]

function stamp(seconds) {
  return new Date(seconds * 1000).toISOString().slice(11, 23).replace('.', ',')
}

function encode(cwd) {
  const captions = lines.map((line, i) =>
    `${i + 1}\n${stamp(i * 20 + 1)} --> ${stamp(i * 20 + 9)}\n${line}\n`)
  writeFileSync(join(cwd, 'captions.srt'), captions.join('\n'))
  // Two independent filtered noise sources give the surf a gentle stereo swell.
  const surf = seed => `anoisesrc=color=pink:seed=${seed}:r=48000,lowpass=f=1600,highpass=f=95,` +
    `tremolo=f=0.15:d=0.75,volume=0.38,afade=in:d=2,afade=out:st=177:d=3`
  return spawn('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps),
    '-vcodec', 'mjpeg', '-i', 'pipe:0', '-f', 'lavfi', '-i', surf(17), '-f', 'lavfi', '-i', surf(33),
    '-i', 'captions.srt', '-filter_complex', '[1:a][2:a]join=inputs=2:channel_layout=stereo[a]',
    '-map', '0:v', '-map', '[a]', '-map', '3:s', '-t', String(seconds), '-c:v', 'libx264', '-threads:v', '4',
    '-pix_fmt', 'yuv420p', '-preset', 'fast', '-crf', '17', '-g', '48', '-c:a', 'aac', '-b:a', '160k',
    '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng', '-metadata', `title=${title}`, '-movflags', '+faststart',
    movie], { cwd, stdio: ['pipe', 'ignore', 'inherit'] })
}

async function frames(page, input) {
  for (let frame = 0; frame < fps * seconds; frame += 8) {
    const batch = await page.evaluate(([start, rate]) =>
      Array.from({ length: 8 }, (_, i) => globalThis.renderScene((start + i) / rate)), [frame, fps])
    for (const data of batch) {
      if (!input.write(Buffer.from(data, 'base64'))) await once(input, 'drain')
    }
  }
  input.end()
}

function verify(cwd) {
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', movie], { cwd }))
  const [video, audio, subs] = probe.streams
  assert.deepEqual([video.codec_name, video.width, video.height, Number(video.nb_frames)], ['h264', 1280, 720, seconds * fps])
  assert.deepEqual([audio.codec_name, audio.channels, Number(audio.duration)], ['aac', 2, seconds])
  assert.deepEqual([subs.codec_name, subs.tags.language], ['mov_text', 'eng'])
}

assert.ok(argv[2], 'Supply a new output directory outside the repository')
const cwd = resolve(argv[2])
mkdirSync(cwd)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.addScriptTag({ path: fileURLToPath(import.meta.resolve('./beacon-scene.mjs')) })
  const backdrop = await page.evaluate(() => globalThis.renderScene(83))
  const poster = await page.evaluate(() => globalThis.renderScene(153, true))
  writeFileSync(join(cwd, 'backdrop.jpg'), Buffer.from(backdrop, 'base64'))
  writeFileSync(join(cwd, 'poster.jpg'), Buffer.from(poster, 'base64'))
  const encoder = encode(cwd)
  try {
    const [[code]] = await Promise.all([once(encoder, 'close'), frames(page, encoder.stdin)])
    assert.equal(code, 0)
  } finally { encoder.kill() }
  verify(cwd)
} finally { await browser.close() }
