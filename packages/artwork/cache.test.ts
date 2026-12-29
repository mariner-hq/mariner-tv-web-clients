import assert from 'node:assert/strict'
import { test } from 'node:test'
import { artworkCache } from './index.ts'

await test('concurrent consumers share one load and keep their URL until both release', async () => {
  const disposed: string[] = []
  let loads = 0
  const cache = artworkCache(() => Promise.resolve(`url${String(++loads)}`), url => disposed.push(url), 1)
  const first = cache.acquire('poster')
  const second = cache.acquire('poster')
  const other = cache.acquire('backdrop')
  assert.equal(await first.ready, 'url1')
  assert.equal(await second.ready, 'url1')
  first.release()
  first.release()
  assert.equal(await other.ready, 'url2')
  assert.deepEqual(disposed, [])
  second.release()
  await other.ready
  assert.deepEqual(disposed, ['url1'])
  cache.clear()
  assert.deepEqual(disposed, ['url1'])
  other.release()
  await other.ready
  assert.deepEqual(disposed, ['url1', 'url2'])
})

await test('a cache hit refreshes recency and clearing disposes remaining artwork', async () => {
  const disposed: string[] = []
  const cache = artworkCache(path => Promise.resolve(path), url => disposed.push(url), 2)
  for (const path of ['a', 'b', 'a', 'c']) {
    const image = cache.acquire(path)
    assert.equal(await image.ready, path)
    image.release()
  }
  assert.deepEqual(disposed, ['b'])
  cache.clear()
  await Promise.resolve()
  assert.deepEqual(disposed, ['b', 'a', 'c'])
})

await test('a late response after clear is discarded without affecting a new request', async () => {
  const disposed: string[] = []
  let loads = 0
  const cache = artworkCache(() => Promise.resolve(`url${String(++loads)}`), url => disposed.push(url))
  const stale = cache.acquire('poster')
  stale.release()
  cache.clear()
  const current = cache.acquire('poster')
  assert.equal(await current.ready, 'url2')
  assert.deepEqual(disposed, ['url1'])
  current.release()
})

await test('failure leaves a placeholder and allows retry', async () => {
  let failed = false
  const cache = artworkCache(() => {
    if (failed) return Promise.resolve('retry')
    failed = true
    throw Error('offline')
  }, () => undefined)
  const first = cache.acquire('poster')
  assert.equal(await first.ready, undefined)
  first.release()
  const next = cache.acquire('poster')
  assert.equal(await next.ready, 'retry')
  next.release()
})
