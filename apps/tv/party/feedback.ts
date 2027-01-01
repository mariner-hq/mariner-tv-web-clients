import { localized } from '../language.ts'
import { RequestError } from '../api/transport.ts'
import { strings as s } from '../strings.ts'
import { baseline } from '../mediaSupport.ts'
import { copy } from './copy.ts'
import en from './en.json' with { type: 'json' }

const messages = localized('tvfeedback', en.tvfeedback)

export function supported() {
  return typeof TextDecoder === 'function' && typeof ReadableStream === 'function' &&
    typeof Response === 'function' && 'body' in Response.prototype &&
    typeof ReadableStream.prototype.getReader === 'function' && baseline()
}

export const unsupported = () => messages.unsupported

export function feedback(error: unknown, action: 'list' | 'enter' | 'lobby') {
  if (!(error instanceof RequestError)) return error instanceof TypeError ? s.offline : s.changeFailed
  if (error.status === 408) return s.offline
  if (error.status === 429) return s.limit
  if (action === 'list') return messages.unavailable
  if (error.status === 409) return action === 'lobby' ? copy().denied : copy().full
  if ([403, 404, 410, 422].includes(error.status)) return messages.gone
  if (error.status === 503) return messages.failed
  return s.changeFailed
}
