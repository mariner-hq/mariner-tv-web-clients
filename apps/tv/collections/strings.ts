import en from './en.json' with { type: 'json' }
import { localized } from '../language.ts'

export const labels = localized('collections', en.collections)
