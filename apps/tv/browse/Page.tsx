import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { resumePoint } from '../../../packages/playback/index.ts'
import { pageSize } from '../api/catalog.ts'
import { strings as s } from '../strings.ts'
import { Icon } from '../Icon.tsx'
import { cardId, type View } from './cards.ts'
import { Content } from './Content.tsx'
import { SavedHeading } from './SavedHeading.tsx'
import { currentFocus, focusPage, turnPage } from './focus.ts'
import type { Navigation } from './navigation.ts'
import { loadPage, type Route } from './pages.ts'
import { useNextPage } from './useNextPage.ts'
import { useWake } from './useWake.ts'
import { Paging, Toolbar } from './Toolbar.tsx'
import { PersonHeader, RelatedTitles } from './People.tsx'
import type { Viewer } from './viewer.ts'

interface Props { viewer: Viewer; nav: Navigation }

function usePage(viewer: Viewer, nav: Navigation) {
  const { route } = nav.current
  const [view, setView] = useState(() => viewer.pages.get(route))
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(!view || route.destination.kind === 'home')
  const refresh = () => {
    if (view?.seasons) viewer.catalog.forgetSuggestions()
    setFailed(false)
    setLoading(true)
  }
  const wake = useWake(route.destination.kind === 'home', viewer, refresh)
  useLayoutEffect(() => {
    if (!loading) return
    let active = true
    void viewer.pages.load(route, () => loadPage(viewer, route)).then(data => {
      if (!active) return
      if (route.offset && data.total !== undefined && route.offset >= data.total) {
        nav.replace({ ...route, offset: Math.max(0, Math.floor((data.total - 1) / pageSize) * pageSize) })
        return
      }
      // Replacing the spotlight can remount the rails. Remember the current tile first.
      if (view && route.destination.kind === 'home' && document.activeElement?.closest('.rail')) nav.save()
      setView(data)
      setLoading(false)
    }, () => {
      if (active) {
        setFailed(true)
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [viewer, route, loading, wake])
  return { view, failed, loading, refresh }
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

function usePosition({ view, nav, viewer }: Props & { view: View }) {
  const { focus } = nav.current
  const [result, setState] = useState<Awaited<ReturnType<Viewer['media']['inspect']>> & { time: number }>()
  const hero = view.hero
  const wake = useWake(nav.current.route.destination.kind === 'item', viewer)
  useLayoutEffect(() => {
    if (hero?.kind !== 'item' || hero.unavailable) return
    let active = true
    void viewer.media.inspect(hero.id).then(value => {
      if (active) setState({ ...value, time: Date.now() })
    }).catch(() => undefined)
    return () => { active = false }
  }, [viewer, hero, wake])
  const state = result?.state ?? undefined
  const position = resumePoint(state)
  useLayoutEffect(() => {
    if (wake && document.activeElement === document.body) focusPage({ row: 'spotlight', item: 'play' })
  }, [result])
  useLayoutEffect(() => {
    if (position && focus?.item === 'restart' && document.activeElement?.getAttribute('data-key') === 'play') {
      focusPage(focus)
    }
  }, [position, focus])
  function action(watched: boolean) {
    const submit = result?.change?.(watched)
    return submit && (async () => { setState({ ...await submit(), time: Date.now() }) })
  }
  return { resumeSeconds: position, duration: state?.duration_seconds, watched: !!state?.completed, checked: result?.time,
    reset: state && action(false), mark: state?.completed ? undefined : action(true) }
}

function Media(props: Props & { view: View }) {
  const { view, nav } = props
  const [preview, select] = useState(nav.current.preview)
  const position = usePosition(props)
  const first = view.rows[0]
  const heroId = view.hero?.id
  if (!first?.wide || !first.cards.some(card => card.id === heroId) || !view.hero) return <Content {...props} {...position} />
  const hero = first.cards.find(card => cardId(card) === preview) ?? view.hero
  const progress = hero.id === view.hero.id ? position
    : { duration: undefined, resumeSeconds: hero.resumeSeconds ?? 0, watched: false }
  return <Content {...props} view={{ ...view, hero }} {...progress} preview={select} />
}

function Results(props: Props & { view: View }) {
  const { view, nav, viewer } = props
  const { route } = nav.current
  return <>
    {view.warning && <p role="alert">{view.warning}</p>}
    {view.suggestion && <div data-row="suggestion">
      <button data-key="suggest" onClick={() => { nav.replace({ ...route, term: view.suggestion || route.term, offset: 0 }) }}>
        {s.suggestion} “{view.suggestion}”
      </button>
    </div>}
    {!!view.total && !view.hero && route.destination.kind !== 'person' && <small class="count">{s.results}: {view.total}</small>}
    <Media {...props} />
    {view.related && <RelatedTitles api={viewer.catalog} view={view} nav={nav} />}
    {!view.hero && !view.rows.length && <p class="empty-page">{emptyMessage(route)}</p>}
    {view.total !== undefined && <Paging nav={nav} total={view.total} />}
  </>
}

function Heading({ nav, viewer, view }: Props & { view: View | undefined }) {
  const { destination } = nav.current.route
  if (view?.hero) return null
  if (view && destination.kind === 'person') return <PersonHeader api={viewer.catalog} target={destination} view={view} />
  const title = 'title' in destination ? destination.title : s[destination.kind]
  const kind = destination.kind
  if (kind === 'collection' || kind === 'playlist' || kind === 'collections' || kind === 'favorites') {
    return <SavedHeading title={title} kind={kind} view={view} />
  }
  return <h1>{title}</h1>
}

function place(previous: Navigation['current']['focus'], view: View | undefined, failed: boolean) {
  if (failed) focusPage({ row: 'refresh', item: 'retry' })
  else if (!previous && !view?.hero && view?.rows[0]?.cards.length) {
    focusPage({ row: view.rows[0].id, item: '' })
  } else focusPage(previous)
}

export function Page({ nav, viewer }: Props) {
  const { focus } = nav.current
  const { view, failed, loading, refresh } = usePage(viewer, nav)
  const placed = useRef(false)
  useLayoutEffect(() => {
    if ((loading && !view) || nav.account) return
    if (!placed.current) {
      placed.current = true
      // The viewer may already be using the toolbar while results load.
      if (!document.activeElement?.closest('article')) place(focus, view, failed)
    } else if (!document.activeElement?.closest('nav')) {
      place(currentFocus() ?? focus, view, failed)
    }
  }, [view, focus, loading, failed])
  const warm = useNextPage(nav.current.route, view, viewer)
  return <article data-page={nav.current.route.destination.kind}
    onFocusIn={event => { nav.track(); warm(event.target) }} onKeyDown={event => { turnPage(nav, view, event) }}>
    <Heading nav={nav} viewer={viewer} view={view} />
    <Toolbar nav={nav} viewer={viewer} />
    {view && <Results key={view.hero?.id} view={view} nav={nav} viewer={viewer} />}
    {failed && <p role="alert">{s.failed}</p>}
    <div data-row="refresh">
      {loading ? <p role="status">{s.loading}</p>
        : <button data-key="retry" onClick={refresh}><Icon name="refresh" />{failed ? s.retry : s.refresh}</button>}
    </div>
  </article>
}
