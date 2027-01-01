import en from './en.json' with { type: 'json' }
import { localized } from '../language.ts'
const translated = localized('tvlabels', en.tvlabels)
export const labels = () => translated
