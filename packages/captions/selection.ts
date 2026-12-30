export interface Defaults { language: string; forced: boolean; mode: unknown }
type Tracks = readonly { servable: boolean; language?: string | null; forced?: boolean; is_default?: boolean }[]

const aliases: Record<string, string> = {
  eng: 'en', spa: 'es', fre: 'fr', fra: 'fr', deu: 'de', ger: 'de', por: 'pt', ara: 'ar', ita: 'it',
  dut: 'nl', nld: 'nl', pol: 'pl', swe: 'sv', rus: 'ru', hin: 'hi', jpn: 'ja', kor: 'ko', chi: 'zh', zho: 'zh',
  cze: 'cs', ces: 'cs', dan: 'da', fin: 'fi', gre: 'el', ell: 'el', heb: 'he', hun: 'hu', ice: 'is', isl: 'is',
  ind: 'id', nor: 'no', per: 'fa', fas: 'fa', rum: 'ro', ron: 'ro', tha: 'th', tur: 'tr', ukr: 'uk', urd: 'ur',
  vie: 'vi', wel: 'cy', cym: 'cy', bul: 'bg', hrv: 'hr', est: 'et', lav: 'lv', lit: 'lt', slk: 'sk', slo: 'sk',
}
function code(value?: string | null) {
  const key = /^([a-z]{2,3})(?:[-_][a-z0-9]{1,8})*$/.exec(value?.trim().toLowerCase() ?? '')?.[1]
  if (!key || ['und', 'mul', 'zxx', 'mis'].includes(key)) return ''
  return aliases[key] ?? key
}

// Automatic selection never forces an expensive stream restart for bitmap tracks.
export function preferred(tracks: Tracks, defaults: Defaults, audio?: string | null) {
  const { mode, forced } = defaults
  if (mode !== 'always' && mode !== 'foreign_audio') return -1
  const language = code(defaults.language)
  if (mode === 'foreign_audio') {
    const spoken = code(audio)
    if (!language || !spoken || spoken === language) return -1
  }
  const available = tracks.filter(track => track.servable)
  const choice = choose(available, language, forced)
  return choice ? tracks.indexOf(choice) : -1
}

function choose(available: Tracks, language: string, forced: boolean) {
  const matching = available.filter(track => language && code(track.language) === language)
  const candidates = matching.length ? matching : available
  const first = forced ? candidates.find(track => track.forced) : undefined
  return first ?? matching[0] ?? available.find(track => track.is_default) ?? available[0]
}
