import type { Preference } from '../api/preferences.ts'
import { localized } from '../language.ts'
import { strings as s } from '../strings.ts'

export const labels = localized('account', {
  avatar: 'Avatar', initials: 'Usar iniciales', theme: 'Tema', regular: 'Estándar', kid: 'Infantil', grandparent: 'Mayores',
  themeHint: 'Recorre los temas para ver los colores. Selecciona uno para guardarlo en tu perfil. Los temas personalizados usan Mariner oscuro en la TV.',
  password: 'Cambiar contraseña', currentPassword: 'Contraseña actual', newPassword: 'Nueva contraseña',
  confirm: 'Repetir contraseña', mismatch: 'Las contraseñas no coinciden.', short: 'Usa al menos 8 caracteres.',
  incorrect: 'Comprueba la contraseña actual.', later: 'Demasiados intentos. Inténtalo más tarde.',
  revoke: 'Al guardar se cerrarán todas las demás sesiones.',
  activity: 'Actividad', started: 'Reproducción iniciada', devices: 'Dispositivos', active: 'Sesiones activas',
  rename: 'Renombrar', merge: 'Fusionar', keep: 'Conservar', remove: 'Desvincular',
  removeNote: 'Se cerrarán todas las sesiones de este dispositivo y se eliminará de la lista.',
  mergeNote: 'Elige el dispositivo que conservará todas las sesiones. No se puede deshacer.',
  sessions: 'Sesiones', current: 'Este televisor', seen: 'Última actividad',
  name: 'Nombre visible', limit: 'Clasificación máxima', hours: 'Horas vistas', plays: 'Reproducciones', completed: 'Finalizados',
  title: 'Ajustes del perfil', reset: 'Restablecer', standard: 'Predeterminado', save: 'Guardar',
  saved: 'Guardado', pending: 'Sin guardar', saving: 'Guardando…',
  playback: 'Reproducción', language: 'Idioma de la interfaz', device: 'Usar el del dispositivo',
  resume: 'Al reanudar', ask: 'Preguntar', volume: 'Volumen inicial',
  mode: 'Mostrar subtítulos', always: 'Siempre', foreign: 'Solo audio extranjero',
  preferred: 'Idioma de subtítulos', none: 'Sin preferencia', forced: 'Preferir subtítulos forzados',
  order: 'Orden de inicio', smart: 'Inteligente', recent: 'Más recientes',
  autoplay: 'Reproducir siguiente episodio', wait: 'Cuenta atrás', finish: 'Al terminar sin reproducción automática',
  stay: 'Quedarme aquí', home: 'Inicio', details: 'Detalles', yes: 'Sí', no: 'No',
  note: 'Estos ajustes se aplican a tu perfil en todos los dispositivos.',
}, {
  avatar: 'Avatar', initials: 'Use initials', theme: 'Theme', regular: 'Standard', kid: 'Child', grandparent: 'Grandparent',
  themeHint: 'Move to preview colors. Select to save to your profile. Custom themes use Mariner Dark on TV.',
  password: 'Change password', currentPassword: 'Current password', newPassword: 'New password',
  confirm: 'Repeat password', mismatch: 'Passwords do not match.', short: 'Use at least 8 characters.',
  incorrect: 'Check your current password.', later: 'Too many attempts. Try again later.',
  revoke: 'Saving signs you out of all other sessions.',
  activity: 'Activity', started: 'Playback started', devices: 'Devices', active: 'Active sessions',
  rename: 'Rename', merge: 'Merge', keep: 'Keep', remove: 'Unlink',
  removeNote: 'This will sign out all sessions on this device and remove it from the list.',
  mergeNote: 'Choose the device to keep. It will inherit all sessions. This cannot be undone.',
  sessions: 'Sessions', current: 'This TV', seen: 'Last active',
  name: 'Display name', limit: 'Rating limit', hours: 'Hours watched', plays: 'Plays', completed: 'Completed',
  title: 'Profile settings', reset: 'Reset', standard: 'Default', save: 'Save',
  saved: 'Saved', pending: 'Unsaved', saving: 'Saving…',
  playback: 'Playback', language: 'Interface language', device: 'Device default',
  resume: 'When resuming', ask: 'Ask', volume: 'Default volume',
  mode: 'Show subtitles', always: 'Always', foreign: 'Foreign audio only',
  preferred: 'Subtitle language', none: 'No preference', forced: 'Prefer forced subtitles',
  order: 'Home screen order', smart: 'Smart', recent: 'Newest first',
  autoplay: 'Autoplay next episode', wait: 'Countdown', finish: 'When playback ends without autoplay',
  stay: 'Stay here', home: 'Home', details: 'Details', yes: 'On', no: 'Off',
  note: 'Changes apply to your profile across devices.',
})

const languages = {
  it: 'Italiano', nl: 'Nederlands', pl: 'Polski', sv: 'Svenska', ru: 'Русский',
  hi: 'हिन्दी', ja: '日本語', ko: '한국어', zh: '中文',
  bg: 'Български', cs: 'Čeština', cy: 'Cymraeg', da: 'Dansk', el: 'Ελληνικά', et: 'Eesti',
  fa: 'فارسی', fi: 'Suomi', he: 'עברית', hr: 'Hrvatski', hu: 'Magyar', id: 'Bahasa Indonesia',
  is: 'Íslenska', lt: 'Lietuvių', lv: 'Latviešu', no: 'Norsk', ro: 'Română', sk: 'Slovenčina',
  th: 'ไทย', tr: 'Türkçe', uk: 'Українська', ur: 'اردو', vi: 'Tiếng Việt',
}

export interface Option { value: boolean | string | number; name: string }

function named(names: Record<string, string>) {
  return Object.keys(names).map(value => ({ value, name: names[value] ?? value }))
}

function row(title: string, items: Option[]) {
  return { title, items }
}

function language(value: unknown, ui: boolean): Option[] {
  const items = [
    { value: '', name: ui ? labels.device : labels.none },
    ...named({ en: 'English', fr: 'Français', de: 'Deutsch', pt: 'Português', ar: 'العربية', es: 'Español' }),
  ]
  if (!ui) items.push(...named(languages))
  if (typeof value === 'string' && /^[a-z]{2,3}$/.test(value) && !items.some(item => item.value === value)) {
    items.push({ value, name: value })
  }
  return items
}

function range(min: number, max: number, suffix: string): Option[] {
  const items = []
  for (let i = min; i <= max; i++) items.push({ value: i, name: `${String(i)}${suffix}` })
  return items
}

function choices({ key, value, options, min, max }: Preference) {
  if (key === 'interface.language') return row(labels.language, language(value, true))
  if (key === 'subtitles.preferred_language') return row(labels.preferred, language(value, false))
  if (key === 'playback.default_volume') {
    return row(labels.volume, range(Math.max(0, min ?? 0), Math.min(100, max ?? 100), '%'))
  }
  if (key === 'playback.next_up_wait' && min != null && max != null) {
    return row(labels.wait, range(Math.max(0, min), Math.min(30, max), ' s'))
  }
  return discrete(key, options)
}

function discrete(key: string, options?: string[]) {
  const tokens = (names: Record<string, string>) => named(names).filter(item => options?.includes(item.value))
  const toggle = [{ value: true, name: labels.yes }, { value: false, name: labels.no }]
  switch (key) {
    case 'playback.autoplay_next': return row(labels.autoplay, toggle)
    case 'playback.on_finish': return row(labels.finish, tokens({ stay: labels.stay, home: labels.home, details: labels.details }))
    case 'playback.resume_behaviour': return row(labels.resume, tokens({ ask: labels.ask, resume: s.resume, restart: s.restart }))
    case 'subtitles.default_mode': return row(labels.mode, tokens({ off: s.off, always: labels.always, foreign_audio: labels.foreign }))
    case 'subtitles.prefer_forced': return row(labels.forced, toggle)
    case 'home.ordering': return row(labels.order, tokens({ smart: labels.smart, recent: labels.recent }))
    default: return undefined
  }
}

export function controls(data: Preference[]) {
  const rows = []
  for (const pref of data) {
    if (pref.hidden !== false) continue
    const group = choices(pref)
    if (!group) continue
    const index = group.items.findIndex(item => item.value === pref.value)
    if (index >= 0) rows.push({ ...group, index, pref })
  }
  return rows
}
