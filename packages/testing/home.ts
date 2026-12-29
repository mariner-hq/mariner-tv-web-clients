import type { HomeFeed, VideoItem } from '../home/index.ts'

export function videoItem(overrides: Partial<VideoItem> = {}): VideoItem {
  return {
    id: 'film', library_id: 'films', title: 'The Crossing',
    position_seconds: 30, duration_seconds: 120, ...overrides,
  }
}

export function homeFeed(overrides: Partial<HomeFeed> = {}): HomeFeed {
  return {
    libraries: [{ id: 'films', type: 'movie' }, { id: 'series', type: 'tv' }, { id: 'songs', type: 'music' }],
    continue_watching: [], up_next: [], featured: [], ...overrides,
  }
}
