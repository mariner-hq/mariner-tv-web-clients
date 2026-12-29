import { social } from './social.ts'

// Keep the room's emoji on the wire and in the transcript. Draw the picker
// and known reactions locally, even on TVs without an emoji font.
export const reactions = ['❤️', '🔥', '😂', '👍', '😮', '😢', '😍', '🙏', '🎉', '😅']
const face = 'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20'
const art = [
  ['#ff8297', 'M12 21 4 13C-2 6 6 0 12 7c6-7 14-1 8 6Z'],
  ['#ff976b', 'M12 22C0 21 3 12 7 8v5Q12 10 11 2q6 4 6 10l2-4Q25 20 12 22Z', 'M9 19q0-3 4-6l2 6'],
  ['#ffda78', face, 'M6 10l2-2 2 2m4 0 2-2 2 2M7 13h10q-5 10-10 0Z'],
  ['#86dfef', 'M2 10h6l4-8q4 0 2 7h6q3 0-1 12H2Z', 'M7 11v9'],
  ['#ffda78', face, 'M8 8v2m8-2v2m-4 3a2 3 0 1 1 0 6 2 3 0 1 1 0-6'],
  ['#a1cbff', face, 'M6 10l3-2m6 0 3 2M8 17q4-5 8 0M6 13v1'],
  ['#ffda78', face, 'M6 8l2 2 2-2m4 0 2 2 2-2M8 14q4 6 8 0'],
  ['#c5b8ff', 'M2 17l5-3L10 3q2-2 2 1 0-3 2-1l3 11 5 3-3 5-7-5-7 5Z', 'M12 4v13'],
  ['#ff9ea8', 'M2 22 7 7 17 17Z', 'M6 13l5 5M12 6l1-4m3 6 4-4m-2 8 4-1'],
  ['#ffda78', face, 'M6 9q2 3 4 0m4 0q2 3 4 0M8 14q4 5 8 0'],
]

export function Reaction({ body }: { body: string }) {
  const index = reactions.indexOf(body)
  const drawing = art[index]
  if (!drawing) return <bdi>{body}</bdi>
  const [color, shape, details] = drawing
  return <span class="chat-symbol" role="img" aria-label={social().names[index]}>
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">
      <path d={shape} fill={color} stroke="#090e1b" stroke-width="1" />
      {details && <path d={details} stroke={index === 8 ? '#ffda78' : '#090e1b'} stroke-width="1.8" fill="none" />}
      {index === 6 && <path fill="#cf2254" d="M8 12 5 9Q4 5 8 7q4-2 3 2ZM16 12l-3-3q-1-4 3-2 4-2 3 2Z" />}
      {index === 9 && <path fill="#2198e0" d="M19 3q5 8 0 8T19 3" />}
    </svg>
    <span aria-hidden="true">{body}</span>
  </span>
}
