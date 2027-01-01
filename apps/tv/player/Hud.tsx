import { clock } from '../../../packages/playback/index.ts'
import { useEffect, useState } from 'preact/hooks'
import { useDelayedRetry } from './buffering.ts'
import { PlayerLoader } from '../PlayerLoader.tsx'
import { Icon } from '../Icon.tsx'
import { strings as s } from '../strings.ts'
import { chapterAt, chapterName, type Marker } from './Markers.tsx'
import type { useSession } from './session.ts'
import { buffered } from './seek.ts'
import { labels } from './strings.ts'

type Session = ReturnType<typeof useSession>

interface Feedback { session: Session; waiting: boolean }

export function Retry({ waiting, session }: Feedback) {
  const pending = !session.failed && !session.recovering && (waiting || !session.stream)
  const delayed = useDelayedRetry(pending, session.request)
  if (!delayed) return null
  return <button onClick={session.retry}><Icon name="restart" />{s.retry}</button>
}

// Only paint the contiguous playable range, in source time like the playhead.
export function bufferStyle(session: Session, video: HTMLVideoElement | null, hidden: boolean) {
  const { stream, duration } = session
  if (hidden || !stream || !duration || !video) return
  const ranges = video.buffered
  const at = video.currentTime
  for (let i = 0; i < ranges.length; i++) {
    if (ranges.start(i) > at || ranges.end(i) < at) continue
    const end = stream.start_seconds + ranges.end(i)
    return { '--buffered': `${String(Math.min(100, end * 100 / duration))}%` }
  }
  return undefined
}

export function Heading({ title, chapters, session }: { title: string; chapters: Marker[]; session: Session }) {
  const { position, duration } = session
  const index = chapterAt(chapters, position)
  return <header class="solo-heading">
    <div>
      <h1><bdi>{title}</bdi></h1>
      {index >= 0 && <div class="solo-chapter">
        <Icon name="playlist" />
        <strong dir="ltr">{index + 1} / {chapters.length}</strong>
        <bdi>{chapterName(chapters, index)}</bdi>
      </div>}
    </div>
    {duration > 0 && <strong dir="ltr">−{clock(Math.max(0, duration - position))}</strong>}
  </header>
}

// A local decoder seek can emit waiting and canplay in the same frame.
function useBuffering(waiting: boolean) {
  const [visible, show] = useState(false)
  useEffect(() => {
    if (!waiting) { show(false); return }
    const timer = window.setTimeout(() => { show(true) }, 200)
    return () => { window.clearTimeout(timer) }
  }, [waiting])
  return waiting && visible
}

// webOS reports waiting while decoding bytes already on the TV. Keep the
// target through seeked: the engine can repaint before it sends canplay.
export function useReadiness({ request, anchor }: Session) {
  const [state, set] = useState<{ request: Session['request']; target?: number }>()
  function stall(video: HTMLVideoElement) {
    const time = video.currentTime
    set(video.seeking && buffered(video, time) ? { request, target: anchor + time } : undefined)
  }
  const target = state?.request === request ? state.target : undefined
  const waiting = state?.request !== request || target !== undefined
  return { target, waiting, stall, ready: () => { set({ request }) } }
}

export function Status({ session, waiting, target }: Feedback & { target: number | undefined }) {
  const buffering = useBuffering(waiting)
  if (session.failed) return <p class="solo-status" role="alert"><Icon name="details" />{s.streamFailed}
    {session.position > 0 && <bdi dir="ltr">{clock(session.position)}</bdi>}
  </p>
  if (buffering && target !== undefined) {
    return <p class="solo-status" role="status"><bdi dir="ltr">{clock(target)}</bdi></p>
  }
  if (buffering || !session.stream) return <PlayerLoader />
  if (session.warning) return <p class="solo-status" role="alert"><Icon name="details" />{s.saveFailed}</p>
  return session.reverted && !waiting ? <p class="solo-status" role="status">{labels.reverted}</p> : null
}
