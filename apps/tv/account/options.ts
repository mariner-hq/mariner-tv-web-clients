import type { Preference } from '../api/preferences.ts'
import { spanish } from '../strings.ts'

export const labels = spanish ? {
  title: 'Reproducción', reset: 'Restablecer', standard: 'Predeterminado', save: 'Guardar',
  autoplay: 'Reproducir siguiente episodio', wait: 'Cuenta atrás', finish: 'Al terminar sin reproducción automática',
  stay: 'Quedarme aquí', home: 'Inicio', details: 'Detalles', yes: 'Sí', no: 'No',
  note: 'Estos ajustes se aplican a tu perfil en todos los dispositivos.',
} : {
  title: 'Playback settings', reset: 'Reset', standard: 'Default', save: 'Save',
  autoplay: 'Autoplay next episode', wait: 'Countdown', finish: 'When playback ends without autoplay',
  stay: 'Stay here', home: 'Home', details: 'Details', yes: 'On', no: 'Off',
  note: 'Changes apply to your profile across devices.',
}

export interface Option { value: boolean | string | number; name: string }

function choices({ key, value, options, min, max }: Preference) {
  if (key === 'playback.autoplay_next') {
    return { title: labels.autoplay, items: [{ value: true, name: labels.yes }, { value: false, name: labels.no }] }
  }
  if (key === 'playback.on_finish') {
    const items = (['stay', 'home', 'details'] as const).filter(token => options?.includes(token))
      .map(token => ({ value: token, name: labels[token] }))
    return { title: labels.finish, items }
  }
  if (key === 'playback.next_up_wait' && typeof value === 'number' && min != null && max != null) {
    const items: Option[] = []
    for (let i = Math.max(0, min); i <= Math.min(30, max); i++) items.push({ value: i, name: `${String(i)} s` })
    return { title: labels.wait, items }
  }
  return undefined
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
