export interface Defaults { language: string; forced: boolean; mode: unknown }
type Tracks = readonly { servable: boolean; language?: string | null; forced?: boolean; is_default?: boolean }[]

const aliases: Record<string, string> = {
  eng: 'en', spa: 'es', fre: 'fr', fra: 'fr', deu: 'de', ger: 'de', por: 'pt', ara: 'ar', ita: 'it',
  dut: 'nl', nld: 'nl', pol: 'pl', swe: 'sv', rus: 'ru', hin: 'hi', jpn: 'ja', kor: 'ko', chi: 'zh', zho: 'zh',
}
function code(value?: string | null) {
  const key = value?.toLowerCase().split('-')[0] ?? ''
  return aliases[key] ?? key
}

// Automatic selection never forces an expensive stream restart for bitmap tracks.
export function preferred(tracks: Tracks, defaults: Defaults, audio?: string | null) {
  const { mode, language } = defaults
  if (mode !== 'always' && mode !== 'foreign_audio') return -1
  const available = tracks.filter(track => track.servable)
  if (mode === 'foreign_audio' && (!language || !audio || code(audio) === code(language))) return -1
  const choice = choose(available, defaults)
  return choice ? tracks.indexOf(choice) : -1
}

function choose(available: Tracks, { language, forced }: Defaults) {
  const matching = available.filter(track => language && code(track.language) === code(language))
  const candidates = matching.length ? matching : available
  const first = forced ? candidates.find(track => track.forced) : undefined
  return first ?? matching[0] ?? available.find(track => track.is_default) ?? available[0]
}
