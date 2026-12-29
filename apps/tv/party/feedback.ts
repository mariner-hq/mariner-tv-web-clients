import { RequestError } from '../api/transport.ts'
import { strings as s } from '../strings.ts'
type Reasons = [string, string, string, string]
const en: Reasons = ['This TV cannot stream Watch Together. Try another device.', 'Unavailable on this server or account.',
  'This party or title is no longer available.', 'The server cannot start the stream right now. Try again later.']
const reasons: Record<string, Reasons> = {
  es: ['Este televisor no admite Ver juntos. Prueba otro dispositivo.', 'No disponible en este servidor o cuenta.',
    'Esta sala o título ya no está disponible.', 'El servidor no puede iniciar la reproducción. Inténtalo más tarde.'],
  fr: ['Ce téléviseur ne prend pas en charge Regarder ensemble. Essayez un autre appareil.', 'Indisponible sur ce serveur ou compte.',
    'Cette salle ou ce titre n’est plus disponible.', 'Le serveur ne peut pas lancer la lecture. Réessayez plus tard.'],
  pt: ['Esta TV não suporta Assistir juntos. Tente outro dispositivo.', 'Indisponível neste servidor ou conta.',
    'Esta sala ou título não está mais disponível.', 'O servidor não pode iniciar a reprodução. Tente mais tarde.'],
  de: ['Dieser Fernseher unterstützt Gemeinsam ansehen nicht. Versuche ein anderes Gerät.', 'Für diesen Server oder dieses Konto nicht verfügbar.',
    'Diese Gruppe oder dieser Titel ist nicht mehr verfügbar.', 'Der Server kann den Stream nicht starten. Versuche es später erneut.'],
  ar: ['هذا التلفاز لا يدعم المشاهدة معًا. جرّب جهازًا آخر.', 'غير متاح على هذا الخادم أو الحساب.',
    'لم تعد هذه الجلسة أو هذا العنوان متاحًا.', 'لا يمكن للخادم بدء البث الآن. حاول لاحقًا.'],
}
const messages = () => reasons[document.documentElement.lang] ?? en

export function supported() {
  return typeof TextDecoder === 'function' && typeof ReadableStream === 'function' &&
    typeof Response === 'function' && 'body' in Response.prototype &&
    typeof ReadableStream.prototype.getReader === 'function' && typeof MediaSource === 'function' &&
    typeof MediaSource.isTypeSupported === 'function' &&
    MediaSource.isTypeSupported('video/mp4; codecs="avc1.42E01E,mp4a.40.2"')
}

export const unsupported = () => messages()[0]

export function feedback(error: unknown, directory = false) {
  if (!(error instanceof RequestError)) return error instanceof TypeError ? s.offline : s.changeFailed
  if (error.status === 408) return s.offline
  if (error.status === 429) return s.limit
  if (directory) return messages()[1]
  if ([403, 404, 410, 422].includes(error.status)) return messages()[2]
  if (error.status === 503) return messages()[3]
  return s.changeFailed
}
