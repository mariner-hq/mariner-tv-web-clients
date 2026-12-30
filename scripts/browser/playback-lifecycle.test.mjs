import { test } from 'node:test'
import { playbackCycles } from './playback-cycles.mjs'

await test('repeated playback, caption changes and far seeks release every reader and object URL', async t => {
  await playbackCycles(t, 5)
})
