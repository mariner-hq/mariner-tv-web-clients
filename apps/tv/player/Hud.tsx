import { clock } from '../../../packages/playback/index.ts'
import { useEffect, useState } from 'preact/hooks'
import { Icon } from '../Icon.tsx'
import { strings as s } from '../strings.ts'
import { chapterAt, chapterName, type Marker } from './Markers.tsx'
import type { useSession } from './session.ts'

type Session = ReturnType<typeof useSession>

const buffering: Record<string, string> = {
  en: 'Buffering…', es: 'Cargando vídeo…', fr: 'Mise en mémoire tampon…',
  de: 'Video wird gepuffert…', pt: 'A carregar vídeo…', ar: 'جارٍ تحميل الفيديو…',
}

interface Feedback { session: Session; waiting: boolean }

export function Retry({ waiting, session }: Feedback) {
  const [delayed, offer] = useState<Session['request']>()
  const pending = !session.failed && (waiting || !session.stream)
  useEffect(() => {
    offer(undefined)
    if (!pending) return
    const timer = window.setTimeout(() => { offer(session.request) }, 8000)
    return () => { window.clearTimeout(timer) }
  }, [pending, session.request])
  if (!pending || delayed !== session.request) return null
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

export function Status({ session, waiting }: Feedback) {
  if (session.failed) return <p class="solo-status" role="alert"><Icon name="details" />{s.streamFailed}
    {session.position > 0 && <bdi dir="ltr">{clock(session.position)}</bdi>}
  </p>
  if (waiting || !session.stream) return <p class="solo-status" role="status">
    {session.stream ? buffering[document.documentElement.lang] ?? s.preparing : s.preparing}
  </p>
  return session.warning ? <p class="solo-status" role="alert"><Icon name="details" />{s.saveFailed}</p> : null
}
