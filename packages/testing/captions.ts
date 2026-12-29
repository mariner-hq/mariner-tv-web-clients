import type { Defaults, preferred } from '../captions/index.ts'

type Track = Parameters<typeof preferred>[0][number]
export function track(overrides: Partial<Track> = {}): Track {
  return { language: 'eng', servable: true, ...overrides }
}

export function defaults(overrides: Partial<Defaults> = {}): Defaults {
  return { language: 'en-US', forced: false, mode: 'always', ...overrides }
}
