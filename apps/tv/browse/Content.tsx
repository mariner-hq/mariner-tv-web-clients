import { useMemo, useState } from 'preact/hooks'
import { Icon } from '../Icon.tsx'
import type { Catalog } from '../api/catalog.ts'
import { Artwork } from '../Artwork.tsx'
import { strings as s } from '../strings.ts'
import { Rail } from './Rail.tsx'
import { EpisodeAction } from './EpisodeAction.tsx'
import { Synopsis } from './Synopsis.tsx'
import { Source } from '../deferred.tsx'
import { HistoryActions } from './HistoryActions.tsx'
import { together } from '../together.ts'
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
  checked?: number | undefined
  reset?: (() => Promise<void>) | undefined
  mark?: (() => Promise<void>) | undefined
  preview?: ((id: string) => void) | undefined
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
    <button data-key="favorite" aria-pressed={selected} aria-busy={busy} onClick={() => { void toggle() }}>
      <Icon name="favorites" />
      <span>{busy ? s.working : selected ? s.remove : s.add}</span>
    </button>
    {failed && <p role="alert">{s.updateFailed}</p>}
  </>
}

function Progress({ card, resumeSeconds, duration, watched, checked }: HeroProps) {
  if (watched) return null
  const fraction = duration ? resumeSeconds / duration : checked ? 0 : card.fraction
  return fraction ? <progress aria-label={s.resume} value={fraction} max={1} /> : null
}

type HeroProps = Props & { card: Card }

const formats: Record<string, string> = {
  es: 'Información técnica', de: 'Mediendaten', fr: 'Infos techniques', pt: 'Dados técnicos', ar: 'معلومات الوسائط',
}

function Playback({ card, nav, resumeSeconds, checked, viewer }: HeroProps) {
  if (card.kind !== 'item' || card.unavailable) return null
  const preference = viewer.media.preferences.resumeMode()
  const play = (restart: boolean) => {
    const fresh = checked && Date.now() - checked < 5000
    const mode = resumeSeconds ? restart ? 'restart' : 'resume' : preference
    nav.launch({ id: card.id, title: card.title, mode, ...(fresh && { resume: resumeSeconds }) })
  }
  const restart = resumeSeconds > 0 && preference === 'restart'
  return <>
    <button class="play" data-key="play" onClick={() => { play(restart) }}>
      <Icon name={restart ? 'restart' : 'play'} />{restart ? s.restart : resumeSeconds ? s.resume : s.play}
    </button>
    {resumeSeconds > 0 && <button data-key="restart" onClick={() => { play(!restart) }}>
      <Icon name={restart ? 'play' : 'restart'} />{restart ? s.resume : s.restart}
    </button>}
  </>
}

function PartyAction({ nav, card }: Pick<HeroProps, 'nav' | 'card'>) {
  if (nav.current.route.destination.kind === 'home' || card.kind !== 'item' || card.unavailable) return null
  return <button data-key="party" onClick={() => { nav.together({ item: card }) }}><Icon name="party" />{together()}</button>
}

function Info({ viewer, id }: Pick<HeroProps, 'viewer'> & { id: string }) {
  const info = formats[document.documentElement.lang] ?? 'Media info'
  return <Synopsis title={info} label={info}><Source viewer={viewer} id={id} /></Synopsis>
}

function Organize({ nav, card, view, viewer }: HeroProps) {
  const { kind, id, title } = card
  const { parent } = nav
  const target = { kind, id, title }
  const link = view.parent
  return <div data-row="organize">
    {(kind === 'item' || kind === 'show') && <button data-key="save"
      onClick={() => { nav.manage({ kind: 'collection', item: { kind, id, title } }) }}><Icon name="add" />{s.addGroup}</button>}
    {parent?.kind === 'collection' && <button data-key="remove"
      onClick={() => { nav.manage({ kind: 'remove', target, collection: parent }) }}>{s.removeGroup}</button>}
    {link && <button data-key="parent" onClick={() => { nav.open(link) }}>
      {link.kind === 'show' ? s.goShow : s.goSeason}
    </button>}
    {card.overview && card.overview.length > 150 && <Synopsis title={title} text={card.overview} />}
    {kind === 'item' && <Info viewer={viewer} id={id} />}
  </div>
}

function Summary({ card, view }: HeroProps) {
  return <>
    {view.label && <span class="eyebrow">{view.label}</span>}
    <h1 class={card.title.length > 30 ? 'long' : undefined} dir="auto">{card.title}</h1>
    {view.facts?.length ? <div class="facts">
      {card.caption && <bdi>{card.caption}</bdi>}
      {view.facts.map(value => <bdi>{value}</bdi>)}
    </div> : card.caption && <strong>{card.caption}</strong>}
    {view.credits && <strong>{view.credits}</strong>}
    {card.overview && <p dir="auto">{card.overview}</p>}
  </>
}

function Hero(props: HeroProps) {
  const { view, nav, viewer, card } = props
  const isSpotlight = nav.current.route.destination.kind === 'home'
  return <section class={isSpotlight ? 'hero' : 'hero detail'}>
    <Artwork art={card} wide class="backdrop" />
    <div class="summary">
      <Summary {...props} />
      {!isSpotlight && <PlaybackLabel {...props} />}
      <Progress {...props} />
      <div data-row="spotlight" data-preview={props.preview && cardId(card)}>
        <Playback {...props} />
        <PartyAction nav={nav} card={card} />
        {view.seasons && <EpisodeAction view={view} viewer={viewer} nav={nav} />}
        {isSpotlight && <button data-key={cardId(card)} onClick={() => { nav.open(card) }}><Icon name="details" />{s.details}</button>}
        {view.favorite !== undefined && <Favorite key={String(view.favorite)} api={viewer.catalog} id={card.id} initial={view.favorite} />}
      </div>
      {!isSpotlight && <Organize {...props} />}
      {!isSpotlight && <HistoryActions {...props} />}
    </div>
  </section>
}

function PlaybackLabel({ watched, resumeSeconds, duration }: Props) {
  if (watched) return <small><Icon name="check" />{s.watched}</small>
  if (!resumeSeconds || !duration) return null
  return <small><bdi dir="ltr">{clock(resumeSeconds)} / {clock(duration)}</bdi> · {Math.ceil((duration - resumeSeconds) / 60)} {s.minutes}</small>
}

export function Content(props: Props) {
  const { view, nav } = props
  const rails = useMemo(() => view.rows.map((row, i) => <Rail key={row.id} row={row} nav={nav}
    preview={i === 0 ? props.preview : undefined} />), [view.rows, nav, props.preview])
  return <>
    {view.hero && <Hero {...props} card={view.hero} />}
    {rails}
  </>
}
