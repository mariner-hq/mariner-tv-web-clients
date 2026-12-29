import { useEffect, useLayoutEffect, useState } from 'preact/hooks'
import { resumePoint } from '../../../packages/playback/index.ts'
import { pageSize } from '../api/catalog.ts'
import { strings as s } from '../strings.ts'
import type { View } from './cards.ts'
import { Content } from './Content.tsx'
import { focusPage, turnPage } from './focus.ts'
import type { Navigation } from './navigation.ts'
import { loadPage, type Route } from './pages.ts'
import { Paging, Toolbar } from './Toolbar.tsx'
import type { Viewer } from './viewer.ts'

interface Props { viewer: Viewer; nav: Navigation }

function usePage(viewer: Viewer, nav: Navigation) {
  const { route } = nav.current
  const [view, setView] = useState<View>()
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!loading) return
    let active = true
    void loadPage(viewer, route).then(data => {
      if (!active) return
      if (route.offset && data.total !== undefined && route.offset >= data.total) {
        nav.replace({ ...route, offset: Math.max(0, Math.floor((data.total - 1) / pageSize) * pageSize) })
        return
      }
      setView(data)
      setLoading(false)
    }, () => {
      if (active) {
        setFailed(true)
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [viewer, route, loading])
  return { view, failed, loading, refresh: () => { setFailed(false); setLoading(true) } }
}

function emptyMessage({ destination, term, filters }: Route) {
  switch (destination.kind) {
    case 'library':
    case 'search': return term || Object.keys(filters ?? {}).length ? s.noResults : destination.kind === 'library' ? s.empty : ''
    case 'collection': return s.emptyGroup
    case 'playlist': return s.emptyList
    case 'favorites': return s.emptyFavorites
    default: return s.empty
  }
}

function Results({ view, nav, viewer }: Props & { view: View }) {
  const { route, focus } = nav.current
  const [state, setState] = useState<Awaited<ReturnType<Viewer['media']['state']>>>()
  const hero = view.hero
  useEffect(() => {
    if (hero?.kind !== 'item' || hero.unavailable) return
    let active = true
    void viewer.media.state(hero.id).then(value => {
      if (active) setState(value)
    }).catch(() => undefined)
    return () => { active = false }
  }, [viewer, hero])
  const position = resumePoint(state)
  useLayoutEffect(() => {
    if (position && focus?.item === 'restart' && document.activeElement?.getAttribute('data-key') === 'play') {
      focusPage(focus)
    }
  }, [position, focus])
  return <>
    {view.warning && <p role="alert">{view.warning}</p>}
    {view.suggestion && <div data-row="suggestion">
      <button data-key="suggest" onClick={() => { nav.replace({ ...route, term: view.suggestion || route.term, offset: 0 }) }}>
        {s.suggestion} “{view.suggestion}”
      </button>
    </div>}
    {!!view.total && !hero && <small class="count">{view.total} {s.results}</small>}
    <Content view={view} nav={nav} viewer={viewer} resumeSeconds={position} duration={state?.duration_seconds}
      watched={!!state?.completed} />
    {!hero && !view.rows.length && <p>{emptyMessage(route)}</p>}
    {view.total !== undefined && <Paging nav={nav} total={view.total} />}
  </>
}

export function Page({ nav, viewer }: Props) {
  const { route, focus } = nav.current
  const { view, failed, loading, refresh } = usePage(viewer, nav)
  const { destination } = route
  useLayoutEffect(() => {
    if (loading || nav.account) return
    if (failed) focusPage({ row: 'refresh', item: 'retry' })
    else if (!focus && !view?.hero && view?.rows[0]?.cards.length) {
      focusPage({ row: view.rows[0].id, item: '' })
    } else focusPage(focus)
  }, [view, focus, loading, failed])
  return <article onFocusIn={nav.track} onKeyDown={event => { turnPage(nav, view, event) }}>
    {!view?.hero && <h1>{'title' in destination ? destination.title : s[destination.kind]}</h1>}
    <Toolbar nav={nav} viewer={viewer} />
    {view && <Results key={view.hero?.id} view={view} nav={nav} viewer={viewer} />}
    {failed && <p role="alert">{s.failed}</p>}
    <div data-row="refresh">
      {loading ? <p role="status">{s.loading}</p>
        : <button data-key="retry" onClick={refresh}>{failed ? s.retry : s.refresh}</button>}
    </div>
  </article>
}
