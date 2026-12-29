import { test } from 'node:test'
import assert from 'node:assert/strict'
import { roomClock } from './index.ts'
import { timeline } from '../testing/party.ts'

void test('absolute time advances while decoder corrections use the session offset', () => {
  let time = 500
  const clock = roomClock(timeline(), 100, () => time)
  time += 3000
  assert.equal(clock.position(), 113)
  assert.equal(clock.correction(12, 30, true), 13)
  assert.equal(clock.correction(12, 30, false), undefined)
  assert.equal(clock.correction(10, 30, false), 13)
  assert.equal(clock.correction(0, 8, true), 8)
  assert.equal(clock.correction(0, NaN, true), undefined)
})

void test('a paused room stays fixed, including before the reader anchor', () => {
  let time = 0
  const clock = roomClock(timeline({ playing: false }), 120, () => time)
  time += 60000
  assert.equal(clock.position(), 110)
  assert.equal(clock.correction(0.06, 30, false), 0)
  assert.equal(clock.correction(0.05, 30, true), undefined)
})
