interface PlaybackState {
  readonly position_seconds: number
  readonly duration_seconds: number
  readonly completed: boolean
}

export function clampSeek(seconds: number, duration: number): number {
  if (!Number.isFinite(seconds) || !Number.isFinite(duration)) return 0
  return Math.max(0, Math.min(seconds, duration))
}

// Allow timestamp rounding at the end of a playlist, including short clips.
export function reachedEnd(position: number, duration: number) {
  return duration > 0 && duration - position <= Math.min(1, duration * 0.02)
}

export function resumePoint(state: PlaybackState | undefined): number {
  if (!state || state.completed || state.position_seconds >= state.duration_seconds) return 0
  return clampSeek(state.position_seconds, state.duration_seconds)
}

function twoDigits(value: number) {
  return value < 10 ? `0${String(value)}` : String(value)
}

export function clock(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  const minutes = Math.floor(total / 60)
  const prefix = minutes < 60 ? String(minutes) : `${String(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}`
  return `${prefix}:${twoDigits(total % 60)}`
}
