import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { pair, type DisplayCode } from './api/pairing.ts'
import type { Session } from './api/session.ts'
import { RequestError } from './api/transport.ts'
import { strings as s } from './strings.ts'

interface Props {
  origin: string
  connected: (session: Session) => void
  cancel: () => void
}

interface QR {
  addData(value: string): void
  make(): void
  getModuleCount(): number
  isDark(row: number, column: number): boolean
}

function QRCode({ url }: { url: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const host: Window & { qrcode?: (size: number, level: string) => QR } = window
    const draw = () => {
      const target = canvas.current
      const context = target?.getContext('2d')
      if (!host.qrcode || !target || !context || url.length > 512) return
      const qr = host.qrcode(0, 'M')
      qr.addData(url)
      qr.make()
      const n = qr.getModuleCount()
      target.width = target.height = (n + 8) * 8
      context.fillStyle = 'white'
      context.fillRect(0, 0, target.width, target.height)
      context.fillStyle = 'black'
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) if (qr.isDark(y, x)) context.fillRect(32 + x * 8, 32 + y * 8, 8, 8)
      }
      target.hidden = false
    }
    if (host.qrcode) {
      draw()
      return
    }
    const script = document.createElement('script')
    script.src = 'qr.js'
    script.onload = draw
    document.head.appendChild(script)
    return () => { script.onload = null; script.remove() }
  }, [url])
  return <canvas hidden ref={canvas} aria-hidden="true" />
}

function message(error: unknown) {
  if (error instanceof RequestError) {
    if ([404, 405].includes(error.status)) return s.unsupportedPair
    if (error.status === 400) return s.codeExpired
    if (error.status === 429) return s.limit
  }
  return s.offline
}

function Challenge({ value }: { value: DisplayCode }) {
  const [now, update] = useState(Date.now)
  useLayoutEffect(() => {
    const timer = window.setInterval(() => { update(Date.now()) }, 1000)
    return () => { window.clearInterval(timer) }
  }, [])
  const seconds = Math.max(0, Math.ceil((value.until - now) / 1000))
  return <>
    <p>{s.instructions}</p>
    <strong dir="ltr">{value.url}</strong>
    <div class="code" dir="ltr">{value.code}</div>
    <div role="timer" dir="ltr">{Math.floor(seconds / 60)}:{`0${String(seconds % 60)}`.slice(-2)}</div>
    <QRCode url={value.url} />
  </>
}

export function Pairing({ origin, connected, cancel }: Props) {
  const [code, display] = useState<DisplayCode>()
  const [problem, set] = useState('')
  const [attempt, retry] = useState(0)
  const back = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    back.current?.focus()
    display(undefined)
    set('')
    return pair(origin, { display, connected, failed: error => { set(message(error)) } })
  }, [origin, attempt])
  return <section class="pairing">
    <h2>{s.connect}</h2>
    {problem ? <p role="alert">{problem}</p> : code ? <Challenge value={code} /> : <p role="status">{s.working}</p>}
    <div data-row="pair">
      <button ref={back} onClick={cancel}>{s.back}</button>
      {problem && problem !== s.unsupportedPair && <button onClick={() => { retry(attempt + 1) }}>{s.retry}</button>}
    </div>
  </section>
}
