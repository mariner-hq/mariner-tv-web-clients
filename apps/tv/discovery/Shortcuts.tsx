import type { Filters } from '../api/discovery.ts'
import { labels } from './labels.ts'

const shortcuts = [
  { key: 'added_desc', filters: { sort: 'added_desc' },
    horizon: 'M0 67L36 42 79 65 119 58 154 71 225 48 300 69V150H0Z',
    silhouette: 'M172 99h70l-11 10h-49ZM203 37v56h-27ZM208 22l30 71h-30Z' },
  { key: 'rating_desc', filters: { sort: 'rating_desc' },
    horizon: 'M0 94L65 61 85 70 145 24 226 85 267 44 300 59V150H0Z',
    silhouette: 'M0 72L80 96 118 63 148 79 213 31 300 95V150H0Z' },
  { key: 'unseen', filters: { watched: false },
    horizon: 'M0 62L34 68 75 54 151 81 300 70V150H0Z',
    silhouette: 'M126 116L200 85 257 79 300 49V150H126ZM211 90l5-43h15l5 43ZM212 43h23v4h-23ZM212 32l11-9 12 9Z' },
] as const

export function Shortcuts({ select }: { select: (filters: Filters) => void }) {
  return <div data-row="shortcuts">
    {shortcuts.map(({ key, filters, horizon, silhouette }) =>
      <button key={key} data-key={key} onClick={() => { select(filters) }}>
        <svg aria-hidden="true" focusable="false" viewBox="0 0 300 150" preserveAspectRatio="none">
          <circle cx="158" cy="50" r="44" opacity=".14" />
          <circle cx="158" cy="50" r="30" />
          <path d="M37 18v10m-5-5h10M89 36h3m140-23h3m34 19h4" stroke="currentColor" stroke-width="2" />
          <path d={horizon} fill="#19233b" opacity=".8" />
          <path d={silhouette} fill="#090e1b" />
        </svg>
        <strong>{labels[key]}</strong>
      </button>)}
  </div>
}
