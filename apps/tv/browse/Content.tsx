import { useState } from 'preact/hooks'
import type { Catalog } from '../api/catalog.ts'
import { Artwork } from '../Artwork.tsx'
import { strings as s } from '../strings.ts'
import { Rail } from './Rail.tsx'
import { EpisodeAction } from './EpisodeAction.tsx'
import type { Viewer } from './viewer.ts'
import { clock } from '../../../packages/playback/index.ts'
import { cardId, type Card, type View } from './cards.ts'
import type { Navigation } from './navigation.ts'

interface Props {
  view: View
  nav: Navigation
  viewer: Viewer
  resumeSeconds: number
  duration: number | undefined
  watched: boolean
}

function Favorite({ api, id, initial }: { api: Catalog; id: string; initial: boolean }) {
  const [selected, setSelected] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function toggle() {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      await api.setFavorite(id, !selected)
      setSelected(!selected)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return <>
    <button data-key="favorite" aria-busy={busy} onClick={() => { void toggle() }}>
      {busy ? s.working : selected ? s.remove : s.add}
    </button>
    {failed && <p role="alert">{s.updateFailed}</p>}
  </>
}

function Progress({ card, resumeSeconds, duration, watched }: HeroProps) {
  if (watched) return null
  const fraction = duration ? resumeSeconds / duration : card.fraction
  return fraction ? <progress aria-label={s.resume} value={fraction} max={1} /> : null
}

type HeroProps = Props & { card: Card }

function Playback({ card, nav, resumeSeconds }: HeroProps) {
  if (card.kind !== 'item' || card.unavailable) return null
  const play = (restart: boolean) => { nav.launch({ id: card.id, title: card.title, restart }) }
  return <>
    <button class="play" data-key="play" onClick={() => { play(false) }}>
      {resumeSeconds ? s.resume : s.play}
    </button>
    {resumeSeconds > 0 && <button data-key="restart" onClick={() => { play(true) }}>
      {s.restart}
    </button>}
  </>
}

function Organize({ nav, card, view, expanded, toggle }: HeroProps & { expanded: boolean; toggle: () => void }) {
  const { kind, id, title } = card
  const { parent } = nav
  const target = { kind, id, title }
  const link = view.parent
  return <div data-row="organize">
    {(kind === 'item' || kind === 'show') && <button data-key="save"
      onClick={() => { nav.manage({ kind: 'collection', item: { kind, id, title } }) }}>{s.addGroup}</button>}
    {parent?.kind === 'collection' && <button data-key="remove"
      onClick={() => { nav.manage({ kind: 'remove', target, collection: parent }) }}>{s.removeGroup}</button>}
    {link && <button data-key="parent" onClick={() => { nav.open(link) }}>
      {link.kind === 'show' ? s.goShow : s.goSeason}
    </button>}
    {card.overview && card.overview.length > 150 && <button data-key="expand" onClick={toggle}>
      {expanded ? s.less : s.more}
    </button>}
  </div>
}

function Summary({ card, view, expanded }: HeroProps & { expanded: boolean }) {
  return <>
    {view.label && <span class="eyebrow">{view.label}</span>}
    <h1>{card.title}</h1>
    {card.caption && <strong>{card.caption}</strong>}
    {card.overview && <p class={expanded ? 'full' : ''}>{card.overview}</p>}
    {view.credits && <small>{view.credits}</small>}
  </>
}

function Hero(props: HeroProps) {
  const { view, nav, viewer, card } = props
  const [expanded, expand] = useState(false)
  const isSpotlight = !!view.label && card.kind !== 'season'
  return <section class={isSpotlight ? 'hero' : 'hero detail'}>
    <Artwork path={card.backdrop ?? card.poster} class="backdrop" />
    <div class="summary">
      <Summary {...props} expanded={expanded} />
      {!isSpotlight && <PlaybackLabel {...props} />}
      <Progress {...props} />
      <div data-row="spotlight">
        <Playback {...props} />
        {view.seasons && <EpisodeAction view={view} viewer={viewer} nav={nav} />}
        {isSpotlight && <button data-key={cardId(card)} onClick={() => { nav.open(card) }}>{s.details}</button>}
        {view.favorite !== undefined && <Favorite key={String(view.favorite)} api={viewer.catalog} id={card.id} initial={view.favorite} />}
      </div>
      {!isSpotlight && <Organize {...props} expanded={expanded} toggle={() => { expand(!expanded) }} />}
    </div>
  </section>
}

function PlaybackLabel({ watched, resumeSeconds, duration }: Props) {
  if (watched) return <small>✓ {s.watched}</small>
  if (!resumeSeconds || !duration) return null
  return <small>{clock(resumeSeconds)} / {clock(duration)} · {Math.ceil((duration - resumeSeconds) / 60)} {s.minutes}</small>
}

export function Content(props: Props) {
  const { view, nav } = props
  return <>
    {view.hero && <Hero {...props} card={view.hero} />}
    {view.rows.map(row => <Rail key={row.id} row={row} nav={nav} />)}
  </>
}
