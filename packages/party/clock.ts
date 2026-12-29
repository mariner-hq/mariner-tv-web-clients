interface Timeline { playing: boolean; position_seconds: number }

export function roomClock(timeline: Timeline, anchor: number, now: () => number) {
  const received = now()
  const position = () => timeline.position_seconds + (timeline.playing ? (now() - received) / 1000 : 0)
  function correction(current: number, duration: number, event: boolean) {
    // Apply remote seeks promptly, but tolerate ordinary decoder jitter between events.
    const tolerance = timeline.playing ? (event ? 0.5 : 2.5) : 0.05
    const target = Math.max(0, Math.min(duration, position() - anchor))
    return Math.abs(current - target) > tolerance ? target : undefined
  }
  return { position, correction }
}
