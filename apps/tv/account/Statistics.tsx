import { useEffect, useState } from 'preact/hooks'
import { watchStats } from '../api/profile.ts'
import type { Viewer } from '../browse/viewer.ts'
import { strings as s } from '../strings.ts'
import { labels as l } from './options.ts'
import { Icon } from '../Icon.tsx'

type Stats = Awaited<ReturnType<typeof watchStats>>
export function useStatistics(viewer: Viewer) {
  const [stats, set] = useState<Stats>()
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    void watchStats(viewer.identity).then(result => { if (active) set(result) }, () => { if (active) fail(true) })
    return () => { active = false }
  }, [attempt, viewer])
  const reload = failed && <button onClick={event => {
    event.currentTarget.parentElement?.querySelector('button')?.focus()
    fail(false)
    retry(attempt + 1)
  }}>{l.hours} · {s.retry}</button>
  return { reload, summary: stats ? <Summary stats={stats} /> : <small role="status">{failed ? s.failed : s.loading}</small> }
}

function hours(seconds: number) {
  return (Math.round(seconds / 360) / 10).toLocaleString(document.documentElement.lang)
}

function Summary({ stats }: { stats: Stats }) {
  const months = stats.monthly?.slice(-6) ?? []
  const max = Math.max(1, ...months.map(row => row.watched_seconds))
  if (!stats.total_watched_seconds && !stats.total_plays && !stats.total_completed_items) return <small>{l.hours} · {s.empty}</small>
  return <>
    <div class="stats">
      <span><Icon name="speed" /><b>{hours(stats.total_watched_seconds)}</b>{l.hours}</span>
      <span><Icon name="play" /><b>{stats.total_plays.toLocaleString(document.documentElement.lang)}</b>{l.plays}</span>
      <span><Icon name="check" /><b>{stats.total_completed_items.toLocaleString(document.documentElement.lang)}</b>{l.completed}</span>
    </div>
    {months.length > 0 && <div class="months" role="group" aria-label={l.hours}>
      {months.map(({ month, watched_seconds }) => <span key={month}>
        <em><i style={{ width: `${String(watched_seconds / max * 100)}%` }} /></em>
        <bdi>{month} · {hours(watched_seconds)}</bdi>
      </span>)}
    </div>}
  </>
}
