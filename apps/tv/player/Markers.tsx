import { useEffect, useMemo, useState } from 'preact/hooks'
import { clock } from '../../../packages/playback/index.ts'
import type { Playback } from '../api/playback.ts'
import { strings as s } from '../strings.ts'
import { Choice, Drawer } from './Drawer.tsx'
import { labels } from './strings.ts'

type Response = Awaited<ReturnType<Playback['markers']>>
export type Marker = Response['markers'][number]

function useAnalysis(api: Playback, id: string) {
  const [response, update] = useState<Response>()
  useEffect(() => {
    let active = true
    let timer: number | undefined
    let retries = 12
    function load() {
      void api.markers(id).then(data => {
        if (!active) return
        update(data)
        const pending = data.analysis_status === 'pending' || data.analysis_status === 'absent'
        if (pending && retries > 0) {
          retries--
          timer = window.setTimeout(load, 5000)
        }
      }).catch(() => undefined)
    }
    update(undefined)
    load()
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [api, id])
  return response?.markers
}

function activeSkip(markers: Marker[] | undefined, position: number, duration: number) {
  const segment = markers?.find(({ kind, start_seconds, end_seconds }) =>
    (kind === 'intro' || kind === 'credits') && start_seconds <= position &&
    end_seconds != null && position < end_seconds && end_seconds <= duration)
  if (!segment?.end_seconds) return
  return { target: segment.end_seconds, label: segment.kind === 'intro' ? s.skip : labels.credits }
}

export function useMarkers(api: Playback, id: string, position: number, duration: number) {
  const markers = useAnalysis(api, id)
  const chapters = useMemo(() => markers?.filter(m => m.kind === 'chapter' && m.start_seconds < duration)
    .sort((a, b) => a.start_seconds - b.start_seconds) ?? [], [markers, duration])
  return { chapters, skip: activeSkip(markers, position, duration) }
}

interface Props {
  chapters: Marker[]
  position: number
  seek: (target: number) => void
  pin: (open: boolean) => void
}

export function chapterAt(chapters: Marker[], position: number) {
  const next = chapters.findIndex(m => m.start_seconds > position)
  return (next < 0 ? chapters.length : next) - 1
}

export function chapterName(chapters: Marker[], index: number) {
  if (index < 0) return ''
  return chapters[index]?.title?.trim() || `${labels.chapter} ${String(index + 1)}`
}

export function Chapters({ chapters, position, seek, pin }: Props) {
  if (!chapters.length) return null
  const current = chapterAt(chapters, position)
  return <Drawer icon="playlist" title={labels.chapters} label={labels.chapters} pin={pin}>
    {dismiss => chapters.map(({ start_seconds }, index) => <div data-row="choice" key={index}>
      <Choice selected={current === index} action={() => { dismiss(); seek(start_seconds) }}>
        <span class="chapter-time">{clock(start_seconds)}</span>
        {chapterName(chapters, index)}
      </Choice>
    </div>)}
  </Drawer>
}
