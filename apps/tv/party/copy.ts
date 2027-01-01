import { localized } from '../language.ts'
const en = {
  minimum: 'Start needs two ready viewers. Ask someone to join with a different account.',
  full: 'The party may be full. Leave another party or try joining again later.',
  denied: 'A viewer may have lost access to this title. Check access and try again.',
  intro: 'Pick a title or join friends. Play, pause and seek together.',
  rooms: 'Open parties', host: 'Hosted by', first: 'Be the first to start one.',
  invite: 'Ask friends on this server to open Watch Together and join your party.',
  check: 'Select Ready when you’re settled in.', wait: 'Waiting for everyone to get ready.',
  go: 'Everyone’s ready. Start when you like.', here: 'In the party',
  creating: 'Creating party…', joining: 'Joining party…', connecting: 'Connecting to the party…',
}
const translated = localized('tvcopy', en)
export const copy = () => translated
