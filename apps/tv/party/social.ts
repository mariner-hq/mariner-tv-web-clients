import { localized } from '../language.ts'
const en = {
  away: 'Away', you: 'You', history: 'Chat history', react: 'React', latest: 'Latest messages',
  names: ['Love', 'Fire', 'Laugh', 'Like', 'Wow', 'Sad', 'Adore', 'Thanks', 'Celebrate', 'Relieved'],
}
const translated = localized('tvsocial', en)
export const social = () => translated
