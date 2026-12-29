import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkpoints } from './index.ts'
import { recorder } from '../testing/progress.ts'

void test('periodic saves wait ten seconds, pause flushes and repeated events coalesce', async () => {
  const { record, writes, warnings } = recorder()
  record(20)
  record(29, true)
  record(30, true)
  record(30)
  record(32)
  await Promise.resolve()
  record(32)
  record(120)
  assert.deepEqual(writes, [30, 32, 100])
  assert.deepEqual(warnings, [false, false])
})

void test('a failed sample can be retried on pause', async () => {
  const { record, writes, warnings, disconnect } = recorder()
  disconnect()
  record(50, true)
  await Promise.resolve()
  record(50, true)
  record(50)
  assert.deepEqual(writes, [50, 50])
  assert.deepEqual(warnings, [true])
})

void test('unknown duration cannot produce a save', () => {
  const record = checkpoints(0, 0, () => assert.fail(), () => assert.fail())
  record(30)
})
