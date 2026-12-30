// Only adjust active, automatically placed lines. Keep authored positioning and
// avoid walking a whole movie's cues every time the controls appear.
export function raiseCaptions(track: TextTrack) {
  const moved = new Set<VTTCue>()
  function restore(cue: VTTCue) {
    moved.delete(cue)
    cue.line = 'auto'
    cue.snapToLines = true
  }
  function automatic(cue: TextTrackCue): cue is VTTCue {
    if (typeof VTTCue === 'undefined' || !(cue instanceof VTTCue) || cue.vertical) return false
    if (cue.line === 'auto' && cue.snapToLines) {
      moved.add(cue)
      cue.snapToLines = false
    }
    return moved.has(cue)
  }
  function place() {
    const active = Array.from(track.activeCues ?? [])
    for (const cue of moved) if (!active.includes(cue)) restore(cue)
    let line = 43
    for (const cue of active) {
      if (!automatic(cue)) continue
      if (cue.line !== line) cue.line = line
      line = Math.max(0, line - 7)
    }
  }
  track.addEventListener('cuechange', place)
  place()
  return () => {
    track.removeEventListener('cuechange', place)
    for (const cue of moved) restore(cue)
  }
}
