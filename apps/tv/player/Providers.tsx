import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { previewCaption, searchCaptions, type Candidate } from '../api/providers.ts'
import { RequestError, type transport } from '../api/transport.ts'
import { remoteCode } from '../remote.ts'
import { strings as s } from '../strings.ts'

export interface Preview {
  client: ReturnType<typeof transport>
  id: string
  apply: (candidate: Candidate, blob: Blob) => void
}

const copy: Record<string, string> = {
  ar: 'البحث عن ترجمة لهذه المشاهدة فقط', de: 'Untertitel nur für diese Wiedergabe suchen',
  es: 'Buscar subtítulos solo para esta reproducción', fr: 'Chercher des sous-titres pour cette lecture uniquement',
  pt: 'Buscar legendas apenas para esta reprodução',
}

const size = 8

function failure(error: unknown) {
  if (error instanceof RequestError && [403, 404, 422].includes(error.status)) return s.unavailable
  return `${s.captionFailed} ${s.retry}`
}

function useProviders({ client, id, apply }: Preview) {
  const [results, set] = useState<Candidate[]>([])
  const [offset, setOffset] = useState(0)
  const [status, report] = useState<{ candidate: Candidate | undefined; message: string }>()
  const busy = status?.message === s.loading
  const area = useRef<HTMLDivElement>(null)
  const focus = useRef(false)
  useLayoutEffect(() => {
    if (!focus.current) return
    focus.current = false
    const root = area.current
    const target = results.length ? '[data-row=candidate] button' : 'button'
    root?.querySelector<HTMLButtonElement>(target)?.focus()
  }, [results, offset])
  function move(start: number) {
    if (busy || start === offset) return
    focus.current = true
    setOffset(start)
  }
  const active = useRef(true)
  useLayoutEffect(() => () => { active.current = false }, [])
  async function request(candidate?: Candidate) {
    if (busy) return
    report({ candidate, message: s.loading })
    try {
      if (candidate) {
        const blob = await previewCaption(client, id, candidate)
        if (active.current) apply(candidate, blob)
      } else {
        const list = await searchCaptions(client, id)
        if (!active.current) return
        focus.current = !!area.current?.contains(document.activeElement)
        setOffset(0)
        set(list)
        report(list.length ? undefined : { candidate, message: s.empty })
      }
    } catch (error) {
      if (!active.current) return
      report({ candidate, message: failure(error) })
    }
  }
  return { area, results, offset, move, status, busy, request }
}

function pageKey(event: KeyboardEvent, offset: number, last: number, move: (start: number) => void) {
  const rtl = document.documentElement.dir === 'rtl'
  const code = remoteCode(event)
  let start
  if (code === 36) start = 0
  else if (code === 35) start = last
  else if ([34, rtl ? 37 : 39].includes(code)) start = offset + size
  else if ([33, rtl ? 39 : 37].includes(code)) start = offset - size
  else return
  event.preventDefault()
  if (start >= 0 && start <= last) move(start)
}

function Results({ results, offset, move, busy, status, request, forced }: ReturnType<typeof useProviders> & { forced: string }) {
  const last = Math.floor((results.length - 1) / size) * size
  const rows = results.slice(offset, offset + size)
  return <>
    <h3 role="status">{s.results} <bdi dir="ltr">{offset + 1}–{offset + rows.length} / {results.length}</bdi></h3>
    {offset > 0 && <div data-row="providers">
      <button aria-disabled={busy} onClick={() => { move(offset - size) }}>{s.earlier}</button>
    </div>}
    {rows.map((row, i) => <div data-row="candidate" key={offset + i}>
      <button aria-disabled={busy}
        onKeyDown={event => { pageKey(event, offset, last, move) }} onClick={() => { void request(row) }}>
        <bdi>{[row.language, row.forced && forced, row.hearing_impaired && 'SDH', row.provider,
          row.release_name || row.title || String(offset + i + 1)].filter(Boolean).join(' · ')}</bdi>
        {status?.candidate === row && <span role="status"> {status.message}</span>}
      </button>
    </div>)}
    {offset < last && <div data-row="providers">
      <button aria-disabled={busy} onClick={() => { move(offset + size) }}>{s.later}</button>
    </div>}
  </>
}

export function Providers(props: Preview & { forced: string }) {
  const state = useProviders(props)
  return <div ref={state.area}>
    <div data-row="providers">
      <button aria-disabled={state.busy} onClick={() => { void state.request() }}>
        <span>{copy[document.documentElement.lang] ?? 'Find subtitles for this playback only'}</span>
        {state.status && !state.status.candidate && <span role="status"> {state.status.message}</span>}
      </button>
    </div>
    {state.results.length > 0 && <Results {...state} forced={props.forced} />}
  </div>
}
