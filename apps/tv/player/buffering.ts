import { useEffect, useState } from 'preact/hooks'
import { strings as s } from '../strings.ts'

const buffering: Record<string, string> = {
  en: 'Buffering…', es: 'Cargando vídeo…', fr: 'Mise en mémoire tampon…',
  de: 'Video wird gepuffert…', pt: 'A carregar vídeo…', ar: 'جارٍ تحميل الفيديو…',
}

export function bufferingLabel() {
  return buffering[document.documentElement.lang] ?? s.preparing
}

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
