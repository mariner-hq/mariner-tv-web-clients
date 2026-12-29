import { useState } from 'preact/hooks'
import type { Catalog } from '../api/catalog.ts'
import { Artwork } from '../Artwork.tsx'
import { strings as s } from '../strings.ts'
import { cardId, type Card, type Target, type View } from './cards.ts'

interface Props {
  view: View
  open: (target: Target) => void
  api: Catalog
  onPlay?: ((target: Target) => void) | undefined
  onRestart?: ((target: Target) => void) | undefined
  resumeSeconds?: number | undefined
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

function Progress({ card }: { card: Card }) {
  return card.fraction ? <progress value={card.fraction} max={1} /> : null
}

type HeroProps = Props & { card: Card }

function Playback({ card, onPlay, onRestart, resumeSeconds = 0 }: HeroProps) {
  if (!onPlay || card.kind !== 'item' || card.unavailable) return null
  const resume = Number.isFinite(resumeSeconds) && resumeSeconds > 0
  return <>
    <button class="play" data-key="play" onClick={() => { onPlay(card) }}>
      {resume ? s.resume : s.play}
    </button>
    {resume && onRestart && <button data-key="restart" onClick={() => { onRestart(card) }}>
      {s.restart}
    </button>}
  </>
}

function Hero(props: HeroProps) {
  const { view, open, api, card } = props
  const isSpotlight = !!view.label && card.kind !== 'season'
  return <section class={isSpotlight ? 'hero' : 'hero detail'}>
    <Artwork path={card.backdrop ?? card.poster} class="backdrop" />
    <div class="summary">
      {view.label && <span class="eyebrow">{view.label}</span>}
      <h1>{card.title}</h1>
      {card.caption && <strong>{card.caption}</strong>}
      {card.overview && <p>{card.overview}</p>}
      {view.credits && <small>{view.credits}</small>}
      <Progress card={card} />
      <div data-row="spotlight">
        <Playback {...props} />
        {isSpotlight && <button data-key={cardId(card)} onClick={() => { open(card) }}>{s.details}</button>}
        {view.favorite !== undefined && <Favorite api={api} id={card.id} initial={view.favorite} />}
      </div>
    </div>
  </section>
}

export function Content(props: Props) {
  const { view, open } = props
  return <>
    {view.hero && <Hero {...props} card={view.hero} />}
    {view.rows.map(row => <section key={row.id}>
      {row.title && <h2>{row.title}</h2>}
      <div class="rail" data-row={row.id}>
        {row.cards.map(card => <button class="tile" data-key={cardId(card)} key={cardId(card)}
          onClick={() => { open(card) }}>
          <Artwork class="poster" path={row.id === 'continue' ? card.backdrop ?? card.poster : card.poster ?? card.backdrop} />
          <Progress card={card} />
          <b>{card.title}</b><small>{card.caption}</small>
        </button>)}
      </div>
    </section>)}
  </>
}
