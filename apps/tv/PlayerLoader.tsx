import { strings as s } from './strings.ts'

export function PlayerLoader() {
  return <div class="port-light" role="status" aria-label={s.loading} />
}
