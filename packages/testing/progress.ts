import { checkpoints } from '../progress/index.ts'

export function recorder(duration = 100) {
  const writes: number[] = []
  const warnings: boolean[] = []
  let offline = false
  const record = checkpoints(20, duration, at => {
    writes.push(at)
    return offline ? Promise.reject(Error('offline')) : Promise.resolve()
  }, warning => { warnings.push(warning) })
  return { record, writes, warnings, disconnect: () => { offline = true } }
}
