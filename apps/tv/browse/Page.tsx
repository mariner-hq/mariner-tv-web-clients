import { useEffect, useLayoutEffect, useState } from 'preact/hooks'
import type { FocusTarget } from '../../../packages/navigation/index.ts'
import { pageSize, type Catalog } from '../api/catalog.ts'
import type { Playback } from '../api/playback.ts'
import type { Selection } from '../player/Player.tsx'
import { resumePoint } from '../../../packages/playback/index.ts'
import { strings as s } from '../strings.ts'
import type { Target, View } from './cards.ts'
import { Content } from './Content.tsx'
import { focusPage } from './focus.ts'
import { loadPage, type Route } from './pages.ts'

interface Props {
  media: Playback
  launch: (selection: Selection) => void
  route: Route
  previous: FocusTarget | undefined
  api: Catalog
  open: (target: Target) => void
  replace: (route: Route) => void
}

function usePage(api: Catalog, route: Route) {
  const [view, setView] = useState<View>()
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!loading) return
    let active = true
    void loadPage(api, route).then(data => {
      if (active) {
        setView(data)
        setLoading(false)
      }
    }, () => {
      if (active) {
        setFailed(true)
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [api, route, loading])
  return { view, failed, loading, refresh: () => { setFailed(false); setLoading(true) } }
}

function Query({ route, replace }: Pick<Props, 'route' | 'replace'>) {
  const [term, setTerm] = useState(route.term)
  return <form data-row="search" onSubmit={event => {
    event.preventDefault()
    if (term.trim()) replace({ ...route, term: term.trim(), offset: 0 })
  }}>
    <input data-key="query" aria-label={s.find} placeholder={s.find} maxLength={256}
      value={term} onInput={event => { setTerm(event.currentTarget.value) }} />
    <button data-key="submit">{s.search}</button>
  </form>
}

function Paging({ route, replace, total }: Pick<Props, 'route' | 'replace'> & { total: number }) {
  const { offset } = route
  if (total <= pageSize && !offset) return null
  const move = (delta: number) => { replace({ ...route, offset: offset + delta }) }
  return <div data-row="pages">
    {offset > 0 && <button data-key="prev" onClick={() => { move(-pageSize) }}>{s.earlier}</button>}
    <strong>{Math.floor(offset / pageSize) + 1} / {Math.ceil(total / pageSize)}</strong>
    {offset + pageSize < total && <button data-key="next" onClick={() => { move(pageSize) }}>{s.later}</button>}
  </div>
}

function Results({ view, props }: { view: View; props: Props }) {
  const { route, open, replace, api, media, launch } = props
  const [position, setPosition] = useState(0)
  const hero = view.hero
  useEffect(() => {
    if (hero?.kind !== 'item' || hero.unavailable) return
    let active = true
    void media.state(hero.id).then(state => {
      if (!active) return
      setPosition(resumePoint(state))
    }).catch(() => undefined)
    return () => { active = false }
  }, [media, hero])
  useLayoutEffect(() => {
    if (position && props.previous?.item === 'restart' && document.activeElement?.getAttribute('data-key') === 'play') {
      focusPage(props.previous)
    }
  }, [position, props.previous])
  const searching = route.destination.kind === 'search'
  const empty = !view.hero && !view.rows.length && (!searching || route.term)
  return <>
    <Content view={view} open={open} api={api} resumeSeconds={position}
      onPlay={({ id, title }) => { launch({ id, title, restart: false }) }}
      onRestart={({ id, title }) => { launch({ id, title, restart: true }) }} />
    {empty && <p>{searching ? s.noResults : s.empty}</p>}
    {view.total !== undefined && <Paging route={route} replace={replace} total={view.total} />}
  </>
}

export function Page(props: Props) {
  const { api, route, previous, replace } = props
  const { view, failed, loading, refresh } = usePage(api, route)
  const { destination } = route
  const searching = destination.kind === 'search'
  useLayoutEffect(() => {
    if (loading) return
    if (failed) focusPage({ row: 'refresh', item: 'retry' })
    else focusPage(previous)
  }, [view, previous, loading, failed])
  return <article>
    {!view?.hero && <h1>{'title' in destination ? destination.title : s[destination.kind]}</h1>}
    {searching && <Query route={route} replace={replace} />}
    {view && <Results view={view} props={props} />}
    {failed && <p role="alert">{s.failed}</p>}
    <div data-row="refresh">
      {loading ? <p role="status">{s.loading}</p>
        : <button data-key="retry" onClick={refresh}>{failed ? s.retry : s.refresh}</button>}
    </div>
  </article>
}
