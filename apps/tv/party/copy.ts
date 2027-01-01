import en from './en.json' with { type: 'json' }
import { localized } from '../language.ts'
const translated = localized('tvcopy', en.tvcopy)
export const copy = () => translated
