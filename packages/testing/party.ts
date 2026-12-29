import type { roomClock } from '../party/index.ts'

export function timeline(overrides: Partial<Parameters<typeof roomClock>[0]> = {}) {
  return { playing: true, position_seconds: 110, ...overrides }
}
