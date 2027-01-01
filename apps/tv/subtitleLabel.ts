import en from './en.json' with { type: 'json' }
import { localized } from './language.ts'

const text = localized('captions', en.captions)

interface Subtitle {
  language?: string | null | undefined
  title?: string | null | undefined
  forced?: boolean | undefined
  hearing_impaired?: boolean | undefined
}

export function subtitleLabel(track: Subtitle, suffix?: string) {
  const language = track.language?.trim()
  const title = track.title?.trim()
  return [language, title !== language && title, track.forced && text.forced, track.hearing_impaired && 'SDH', suffix]
    .filter(Boolean).join(' · ')
}

export const forcedLabel = () => text.forced
