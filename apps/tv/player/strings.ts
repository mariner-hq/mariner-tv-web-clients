import { localized } from '../language.ts'

export const labels = localized('player', {
  chapters: 'Capítulos', chapter: 'Capítulo', credits: 'Saltar créditos',
  speed: 'Velocidad', quality: 'Calidad', auto: 'Automática', rateError: 'Esta velocidad no está disponible.',
  cancel: 'Cancelar reproducción automática', starts: 'Empieza en',
  seek: 'Izquierda o derecha para elegir posición · OK para saltar · Abajo para cancelar',
  back: 'Retroceder 10 segundos', forward: 'Avanzar 10 segundos',
}, {
  chapters: 'Chapters', chapter: 'Chapter', credits: 'Skip credits',
  speed: 'Speed', quality: 'Quality', auto: 'Auto', rateError: 'This speed is unavailable.',
  cancel: 'Cancel autoplay', starts: 'Starts in',
  seek: 'Choose a position with Left or Right · OK to jump · Down to cancel',
  back: 'Rewind 10 seconds', forward: 'Forward 10 seconds',
})
