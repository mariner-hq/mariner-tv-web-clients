import assert from 'node:assert/strict'
import { test } from 'node:test'
import { playbackState } from '../testing/playback.ts'
import { clampSeek, clock, reachedEnd, resumePoint } from './index.ts'

await test('playlist rounding allows up to two percent of a title capped at one second', () => {
  assert.equal(reachedEnd(45, 0), false)
  assert.equal(reachedEnd(45, 120), false)
  assert.equal(reachedEnd(119, 120), true)
  assert.equal(reachedEnd(118.99, 120), false)
  assert.equal(reachedEnd(9.75, 10), false)
  assert.equal(reachedEnd(9.9, 10), true)
})

await test('only unfinished, in-range positions resume', () => {
  assert.equal(resumePoint(playbackState({ position_seconds: 30.75 })), 30.75)
  assert.equal(resumePoint(undefined), 0)
  assert.equal(resumePoint(playbackState({ completed: true })), 0)
  assert.equal(resumePoint(playbackState({ duration_seconds: NaN })), 0)
  for (const position_seconds of [-2, 0, 120, 121, Infinity, NaN]) {
    assert.equal(resumePoint(playbackState({ position_seconds })), 0)
  }
})

await test('seeks preserve fractions within the playable interval', () => {
  assert.equal(clampSeek(15.1, 30), 15.1)
  assert.equal(clampSeek(31, 30.5), 30.5)
  assert.equal(clampSeek(-10, 30), 0)
  assert.equal(clampSeek(10, -1), 0)
  assert.equal(clampSeek(10, Infinity), 0)
  assert.equal(clampSeek(NaN, 30), 0)
})

await test('the clock shows whole elapsed seconds and adds hours only when needed', () => {
  assert.equal(clock(NaN), '0:00')
  assert.equal(clock(-1), '0:00')
  assert.equal(clock(62.99), '1:02')
  assert.equal(clock(3599.99), '59:59')
  assert.equal(clock(3600), '1:00:00')
  assert.equal(clock(90061), '25:01:01')
})
