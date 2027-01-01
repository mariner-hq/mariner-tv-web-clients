import en from './en.json' with { type: 'json' }
import { localized } from '../language.ts'
const translated = localized('tvsocial', en.tvsocial)
export const social = () => translated
