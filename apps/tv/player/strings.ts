import { spanish } from '../strings.ts'

export const labels = spanish ? {
  speed: 'Velocidad', quality: 'Calidad', auto: 'Automática', rateError: 'Esta velocidad no está disponible.',
  cancel: 'Cancelar reproducción automática', starts: 'Empieza en',
  seek: '← → Elegir posición · OK para saltar · ↓ para cancelar',
  back: 'Retroceder 10 segundos', forward: 'Avanzar 10 segundos',
} : {
  speed: 'Speed', quality: 'Quality', auto: 'Auto', rateError: 'This speed is unavailable.',
  cancel: 'Cancel autoplay', starts: 'Starts in',
  seek: '← → Choose a position · OK to jump · ↓ to cancel',
  back: 'Rewind 10 seconds', forward: 'Forward 10 seconds',
}
