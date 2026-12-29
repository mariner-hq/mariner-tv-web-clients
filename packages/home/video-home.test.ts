import assert from 'node:assert/strict'
import { test } from 'node:test'
import { homeFeed, videoItem } from '../testing/home.ts'
import { suggestedEpisode, videoHome } from './index.ts'

await test('episode shortcuts match exact seasons, prefer resume, and exclude missing or finished episodes', () => {
  const next = videoItem({ id: 'next', season_id: 'two' })
  const resume = videoItem({ id: 'resume', season_id: 'one' })
  const feed = homeFeed({
    continue_watching: [videoItem(), videoItem({ season_id: 'two', missing_since: 1 }),
      videoItem({ season_id: 'two', position_seconds: 120 }), resume],
    up_next: [next],
  })
  assert.equal(suggestedEpisode(feed, ['one', 'two']), resume)
  assert.equal(suggestedEpisode(feed, ['two']), next)
  assert.equal(suggestedEpisode(feed, ['other']), undefined)
})

await test('spotlighting a title preserves its place and episode context in Continue Watching', () => {
  const first = videoItem({ title: null, duration_seconds: null })
  const episode = videoItem({
    id: 'ep', library_id: 'series', show_title: 'Harbour', season_number: 2, episode_number: 5,
  })
  const feed = homeFeed({ continue_watching: [first, episode], up_next: [videoItem({ id: 'next' })] })
  const { continuing, spotlight } = videoHome(feed, 0)
  assert.deepEqual(continuing.map(card => card.item), [first, episode])
  assert.deepEqual(spotlight, {
    kind: 'resume', item: episode, progress: { position: 30, fraction: 0.25, remaining: 90 },
  })
})

await test('unknown, non-finite and finished progress cannot displace Up Next', () => {
  const invalid = [
    videoItem({ position_seconds: null }), videoItem({ position_seconds: 0 }),
    videoItem({ position_seconds: NaN }), videoItem({ duration_seconds: Infinity }),
    videoItem({ position_seconds: 120 }), videoItem({ position_seconds: 121 }),
  ]
  const next = videoItem({ id: 'next', library_id: 'series' })
  const feed = homeFeed({ continue_watching: invalid, up_next: [next] })
  const { continuing, spotlight } = videoHome(feed, 0)
  assert.ok(continuing.every(card => card.progress === undefined))
  assert.deepEqual(spotlight, { kind: 'next', item: next })
})

await test('music, unavailable files and unknown libraries cannot become video actions', () => {
  const excluded = [
    videoItem({ library_id: 'songs' }), videoItem({ missing_since: 0 }), videoItem({ library_id: 'gone' }),
  ]
  const feed = homeFeed({ continue_watching: excluded, up_next: excluded })
  assert.deepEqual(videoHome(feed, 0), { continuing: [], upNext: [], spotlight: undefined })
})

await test('featured movies and shows rotate at midnight UTC after filtering', () => {
  const feed = homeFeed({ featured: [
    { kind: 'music', item: videoItem({ library_id: 'songs' }) },
    { kind: 'movie', item: videoItem({ missing_since: 1 }) },
    { kind: 'movie', item: videoItem() },
    { kind: 'tv', show: { id: 'show', title: 'Harbour' } },
  ] })
  for (const [time, index] of [[NaN, 2], [86_399_999, 2], [86_400_000, 3], [-1, 3]] as const) {
    assert.deepEqual(videoHome(feed, time).spotlight, { kind: 'featured', entry: feed.featured[index] })
  }
})
