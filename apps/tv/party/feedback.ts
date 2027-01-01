import { localized } from '../language.ts'
import { RequestError } from '../api/transport.ts'
import { strings as s } from '../strings.ts'
import { baseline } from '../mediaSupport.ts'
import { copy } from './copy.ts'
type Reasons = [string, string, string, string]
const en: Reasons = ['This TV cannot stream Watch Together. Try another device.', 'Unavailable on this server or account.',
  'This party or title is no longer available.', 'The server cannot start the stream right now. Try again later.']
const translated = localized('tvfeedback', { lines: en })
const messages = () => translated.lines

export function supported() {
  return typeof TextDecoder === 'function' && typeof ReadableStream === 'function' &&
    typeof Response === 'function' && 'body' in Response.prototype &&
    typeof ReadableStream.prototype.getReader === 'function' && baseline()
}

export const unsupported = () => messages()[0]

export function feedback(error: unknown, action: 'list' | 'enter' | 'lobby') {
  if (!(error instanceof RequestError)) return error instanceof TypeError ? s.offline : s.changeFailed
  if (error.status === 408) return s.offline
  if (error.status === 429) return s.limit
  if (action === 'list') return messages()[1]
  if (error.status === 409) return action === 'lobby' ? copy().denied : copy().full
  if ([403, 404, 410, 422].includes(error.status)) return messages()[2]
  if (error.status === 503) return messages()[3]
  return s.changeFailed
}
