import type { resumePoint } from '../playback/index.ts'

type SavedState = NonNullable<Parameters<typeof resumePoint>[0]>

export function playbackState(overrides: Partial<SavedState> = {}): SavedState {
  return { position_seconds: 30, duration_seconds: 120, completed: false, ...overrides }
}
