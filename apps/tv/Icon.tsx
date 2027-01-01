// Draw controls directly: TV system fonts can lack even common media symbols.
const paths = {
  chat: 'M6 4h12q3 0 3 3v7q0 3-3 3h-7l-6 4v-4q-2 0-2-3V7q0-3 3-3M8 10.5h.2m3.7 0h.2m3.7 0h.2',
  party: 'M14 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M3 20a8 7 0 0 1 16 0M17 4a3 3 0 0 1 0 6m1 4q4 1 4 6',
  play: 'M6 4v16l14-8z',
  pause: 'M6 4h3v16H6zM15 4h3v16h-3z',
  stop: 'M5 5h14v14H5z',
  next: 'M5 5v14l11-7zM19 5v14',
  previous: 'M19 5v14L8 12zM5 5v14',
  rewind: 'M10 1 6 4l4 3M7 4a9 9 0 1 1-3.5 5',
  forward: 'M14 1l4 3-4 3m3-3a9 9 0 1 0 3.5 5',
  restart: 'M4 4v6h6M4 10a8.6 8.6 0 1 1 .8 6',
  speed: 'M3 18a10 10 0 1 1 18 0M12 14l5-6M5 13h1m1-5 1 1m4-4v1m6 7h1M11 15a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  audio: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  quality: 'M4 4h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V6q0-2 2-2M8 21h8M7 14v-3m5 3V9m5 5V7',
  captions: 'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2M6 11h2m4 0h6M6 15h7m3 0h2',
  check: 'M4 12l5 5L20 6',
  back: 'M20 12H4m7-7-7 7 7 7',
  close: 'M5 5l14 14M5 19 19 5',
  chevronDown: 'M5 9l7 7 7-7',
  chevronRight: 'M9 5l7 7-7 7',
  home: 'M3 10l9-7 9 7v11h-6v-7H9v7H3z',
  libraries: 'M4 4v16M9 4v16m5-15 5 15',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  collections: 'M3 6q0-2 2-2h5l3 3h6q2 0 2 2v9q0 2-2 2H5q-2 0-2-2zM3 10h18',
  favorites: 'M12 21 3.8 13C-2 6 6 0 12 7c6-7 14-1 8.2 6z',
  playlist: 'M3 6h13M3 12h10M3 18h7m6-6 6 4-6 4z',
  profile: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  details: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.3',
  add: 'M5 12h14M12 5v14',
  refresh: 'M3 4v6h6M3 10a9 9 0 0 1 17-2m1 12v-6h-6m6 0a9 9 0 0 1-17 2',
}

export function Icon({ name }: { name: keyof typeof paths }) {
  const solid = ['play', 'pause', 'stop', 'next', 'previous'].includes(name)
  return <svg class="icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24"
    fill={solid ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.85"
    stroke-linejoin="round" stroke-linecap="round"><path d={paths[name]} /></svg>
}
