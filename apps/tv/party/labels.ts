import { localized } from '../language.ts'
const en = {
  everyone: 'Subtitles for everyone', personal: 'Only me',
  create: 'Create party', join: 'Join', leave: 'Leave party', ready: 'Ready', waiting: 'Not ready',
  start: 'Start', live: 'Live', lobby: 'Lobby', chat: 'Chat', send: 'Send', ended: 'Party ended',
  empty: 'No parties available', reconnect: 'Reconnecting…', minimum: 'Waiting for another viewer',
}
const translated = localized('tvlabels', en)
export const labels = () => translated
