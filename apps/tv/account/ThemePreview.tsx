import { labels } from './options.ts'

// Draw with the active TV palette, without requesting viewer artwork.
export function ThemePreview() {
  return <div class="theme-preview">
    <svg viewBox="0 0 400 255" aria-hidden="true">
      <defs>
        <linearGradient id="tide" x2="0" y2="1">
          <stop stop-color="var(--accent)" stop-opacity=".42" />
          <stop offset="1" stop-color="var(--surface)" />
        </linearGradient>
      </defs>
      <circle cx="268" cy="111" r="73" fill="var(--accent)" opacity=".09" />
      <circle cx="268" cy="111" r="47" fill="var(--accent)" />
      <path fill="var(--ink)" opacity=".32" d="M0 79l65 25 36-8 95 39 85-24 34 9 85-44v96H0z" />
      <path fill="var(--surface)" d="M0 99l53 11 63 31 64-12 44 14 92-8 84-37v157H0z" />
      <path fill="url(#tide)" d="M0 152h400v103H0z" />
      <path stroke="var(--accent)" stroke-width="3" stroke-linecap="round"
        d="M235 158h64m-50 9h37m-55 11h44m9 0h14m-44 13h27m-20 15h13" />
      <path fill="var(--ink)" d="M149 72v104H98q36-44 51-104m6 22 37 82h-37z" />
      <path fill="var(--accent)" d="M90 182h110l-15 12h-79zM149 72V53l30 9z" />
      <path fill="var(--surface)" d="M0 175l49 13 53 33 137 34H0zm400-12-52 17-44 48-82 27h178z" />
      <path fill="none" stroke="var(--ink)" stroke-width="2" d="M54 46q10 0 15 7 4-9 12-10m4 20q7-1 10 5 4-7 10-7" />
    </svg>
    <p>{labels.themeHint}</p>
  </div>
}
