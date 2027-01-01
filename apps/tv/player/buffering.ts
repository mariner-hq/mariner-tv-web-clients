import { useEffect, useState } from 'preact/hooks'

export function useDelayedRetry(pending: boolean, request: object | string) {
  const [delayed, offer] = useState<object | string>()
  useEffect(() => {
    offer(undefined)
    if (!pending) return
    const timer = window.setTimeout(() => { offer(() => request) }, 8000)
    return () => { window.clearTimeout(timer) }
  }, [pending, request])
  return pending && delayed === request
}
