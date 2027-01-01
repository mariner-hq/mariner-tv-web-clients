import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { clock, resumePoint } from '../../../packages/playback/index.ts'
import type { Details, Season } from '../api/catalog.ts'
import type { Playback } from '../api/playback.ts'
import { PlayerLoader } from '../PlayerLoader.tsx'
import { strings as s } from '../strings.ts'
import { Choice, Drawer } from './Drawer.tsx'
import type { Selection } from './session.ts'

interface Props {
  api: Playback
  current: string
  season: string
  next: (selection: Selection) => void
}
interface Location { id: string; offset?: number }
type Page = Awaited<ReturnType<Playback['catalog']['episodes']>>
type History = Awaited<ReturnType<Playback['historyFor']>>

function validPage(page: Page, offset: number) {
  return page.offset === offset && page.limit > 0 && (page.items.length > 0 || offset >= page.total)
}

// Locate the playing episode on first open. Later page requests are explicit.
async function locate({ api, current, season }: Props, location: Location, active: () => boolean) {
  let offset = location.offset ?? 0
  let end = Infinity
  while (active()) {
    const page = await api.catalog.episodes(location.id, offset)
    if (!validPage(page, offset)) throw Error('Invalid episode page')
    end = Math.min(end, page.total)
    offset += page.items.length
    if (location.offset != null || location.id !== season || offset >= end || page.items.some(item => item.id === current)) return page
  }
  return undefined
}

function usePage(props: Props, location: Location) {
  const [page, set] = useState<Page | 'failed'>()
  const [history, update] = useState<History>()
  useLayoutEffect(() => {
    let active = true
    set(undefined)
    update(undefined)
    void locate(props, location, () => active).then(result => {
      if (!active || !result) return
      set(result)
      const ids = result.items.filter(item => item.missing_since == null).map(item => item.id)
      void props.api.historyFor(ids).then(data => { if (active) update(data) }).catch(() => undefined)
    }, () => { if (active) set('failed') })
    return () => { active = false }
  }, [location])
  return { page, history }
}

function useSeasons({ api, season }: Props) {
  const [seasons, set] = useState<Season[]>([])
  const [attempt, retry] = useState(0)
  const [failed, fail] = useState(false)
  useLayoutEffect(() => {
    let active = true
    fail(false)
    void api.catalog.season(season).then(data => {
      if (!active) return
      set([data.season])
      if (!data.show.id) return
      return api.catalog.seasons(data.show.id).then(rows => {
        if (active && rows.some(row => row.id === season)) set(rows)
      })
    }).catch(() => { if (active) fail(true) })
    return () => { active = false }
  }, [api, season, attempt])
  return { seasons, failed, retry: () => { retry(attempt + 1) } }
}

function name(season: Season) {
  return season.name || `${s.season} ${String(season.season_number)}`
}

function progress(item: Details, history: History) {
  const state = history ? history.get(item.id) : {
    completed: false, position_seconds: item.position_seconds ?? 0, duration_seconds: item.duration_seconds ?? 0,
  }
  const at = resumePoint(state ?? undefined)
  return state?.completed ? s.watched : at ? `${s.resume} · ${clock(at)}` : ''
}

function Episode({ item, current, history, play }: {
  item: Details; current: string; history: History; play: (title: string) => void
}) {
  const label = item.episode_number == null ? '' : `${s.episode} ${String(item.episode_number)}`
  const title = item.title || label || s.untitled
  const caption = [item.title && label, progress(item, history)].filter(Boolean).join(' · ')
  return <div data-row="choice">
    {item.missing_since != null ? <button disabled>{title} · {s.unavailable}</button> :
      <Choice selected={item.id === current} action={() => { play(title) }}>
        <bdi>{title}</bdi>{caption && <small>{caption}</small>}
      </Choice>}
  </div>
}

function List(props: Props & { dismiss: () => void; picking: boolean; pick: (value: boolean) => void }) {
  const [location, go] = useState<Location>({ id: props.season })
  const { picking, pick } = props
  const { seasons, failed, retry } = useSeasons(props)
  const season = seasons.find(row => row.id === location.id)
  const { page, history } = usePage(props, location)
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const root = list.current
    if (!root) return
    const target = root.querySelector('button[aria-pressed=true], [data-row=retry] button') ?? root.querySelector('[data-row=choice] button:enabled')
    if (target instanceof HTMLButtonElement) target.focus()
    else root.closest('dialog')?.querySelector<HTMLButtonElement>('button:enabled')?.focus()
  }, [page, picking])
  function play(item: Details, title: string) {
    props.dismiss()
    if (item.id !== props.current) props.next({ id: item.id, title, season: location.id, mode: props.api.preferences.resumeMode() })
  }
  return <div class="episode-list" ref={list}>
    {picking ? seasons.map(row => <div data-row="choice" key={row.id}>
      <Choice selected={row === season} action={() => { pick(false); if (row !== season) go({ id: row.id }) }}>
        {name(row)}
      </Choice>
    </div>) : <>
      {failed ? <div data-row="seasons"><button onClick={retry}>{s.seasons} · {s.retry}</button></div> :
      season && <div data-row="seasons"><button disabled={seasons.length < 2} onClick={() => { pick(true) }}>
        {s.seasons} · {name(season)}
      </button></div>}
      <Rows page={page} history={history} current={props.current} play={play} location={location} go={go} />
    </>}
  </div>
}

function Rows({ page, history, current, play, location, go }: ReturnType<typeof usePage> & {
  current: string; play: (item: Details, title: string) => void; location: Location; go: (location: Location) => void
}) {
  if (!page) return <PlayerLoader />
  if (page === 'failed') return <div data-row="retry"><button onClick={() => { go({ ...location }) }}>{s.failed} · {s.retry}</button></div>
  const { items, offset, limit, total } = page
  const move = (offset: number) => { go({ id: location.id, offset }) }
  return <>
    {offset > 0 && <div data-row="earlier"><button onClick={() => { move(Math.max(0, offset - limit)) }}>{s.earlier}</button></div>}
    {!items.length && <p>{s.empty}</p>}
    {items.map(item => <Episode key={item.id} item={item} current={current} history={history} play={title => { play(item, title) }} />)}
    {offset + items.length < total && <div data-row="later"><button onClick={() => { move(offset + items.length) }}>{s.later}</button></div>}
  </>
}

export function Episodes({ pin, ...props }: Props & { pin: (open: boolean) => void }) {
  const [picking, pick] = useState(false)
  return <Drawer title={s.episodeList} label={s.episodeList} icon="playlist" pin={pin}
    back={picking ? () => { pick(false) } : undefined}>
    {dismiss => <List {...props} dismiss={dismiss} picking={picking} pick={pick} />}
  </Drawer>
}
