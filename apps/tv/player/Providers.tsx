import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { previewCaption, searchCaptions, type Candidate } from '../api/providers.ts'
import { RequestError, type transport } from '../api/transport.ts'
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

export function Providers({ client, id, apply, forced }: Preview & { forced: string }) {
  const [results, set] = useState<Candidate[]>()
  const [status, report] = useState('')
  const active = useRef(true)
  useLayoutEffect(() => () => { active.current = false }, [])
  async function request(candidate?: Candidate) {
    if (status === s.loading) return
    report(s.loading)
    try {
      if (candidate) {
        const blob = await previewCaption(client, id, candidate)
        if (active.current) apply(candidate, blob)
      } else {
        const list = await searchCaptions(client, id)
        if (!active.current) return
        set(list)
        report(list.length ? '' : s.empty)
      }
    } catch (error) {
      if (!active.current) return
      const disabled = error instanceof RequestError && [403, 404, 422].includes(error.status)
      report(disabled ? s.unavailable : `${s.captionFailed} ${s.retry}`)
    }
  }
  return <>
    <div data-row="providers">
      <button onClick={() => { void request() }}>
        {copy[document.documentElement.lang] ?? 'Find subtitles for this playback only'}
      </button>
    </div>
    {status && <p role="status">{status}</p>}
    {results?.map((row, i) => <div data-row="choice" key={i}>
      <button onClick={() => { void request(row) }}>
        <bdi>{[row.language, row.forced && forced, row.hearing_impaired && 'SDH', row.provider,
          row.release_name || row.title || String(i + 1)].filter(Boolean).join(' · ')}</bdi>
      </button>
    </div>)}
  </>
}
