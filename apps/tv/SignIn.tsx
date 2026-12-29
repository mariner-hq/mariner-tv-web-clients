import { useLayoutEffect, useState } from 'preact/hooks'
import { login, remember, type Session } from './api/session.ts'
import { proxyOrigin, RequestError, serverOrigin } from './api/transport.ts'
import { focusControl, listenRemote } from './remote.ts'
import { strings as s } from './strings.ts'

interface Props {
  initial: string
  message: string
  connected: (session: Session, notice: string) => void
}

function loginMessage(error: unknown) {
  if (error instanceof RequestError && error.status === 401) return s.loginFailed
  if (error instanceof RequestError && error.status === 429) return s.limit
  return s.offline
}

export function SignIn({ initial, message, connected }: Props) {
  const [address, setAddress] = useState(proxyOrigin ?? initial)
  const [problem, setProblem] = useState(message)
  const [busy, setBusy] = useState(false)
  const [info, setInfo] = useState(false)
  useLayoutEffect(() => {
    if (!busy) focusControl(document.querySelector<HTMLElement>(info ? '#back' : 'input:enabled'))
    return listenRemote(() => {
      setInfo(false)
      return info
    })
  }, [busy, info])

  async function submit(data: FormData) {
    let origin: string
    try { origin = serverOrigin(address) } catch {
      setProblem(s.invalid)
      focusControl(document.querySelector<HTMLElement>('#address'))
      return
    }
    setBusy(true)
    try {
      const session = await login(origin, field(data, 'username').trim(), field(data, 'password'))
      const saved = remember(data.has('stay') ? session : undefined)
      connected(session, saved ? '' : s.storage)
    } catch (error) {
      setProblem(loginMessage(error))
      setBusy(false)
    }
  }

  return <main class="welcome">
    <header><img class="mark" src="logo.svg" alt="" /><h1>Mariner</h1><p>{s.tagline}</p></header>
    {info ? <section><h2>{s.device}</h2><p>Mariner {document.documentElement.dataset.version}</p><p>{navigator.userAgent}</p>
      <div data-row=""><button id="back" onClick={() => { setInfo(false) }}>{s.back}</button></div></section>
      : <form onSubmit={event => {
        event.preventDefault()
        if (!busy) void submit(new FormData(event.currentTarget))
      }}>
        <Fields address={address} change={setAddress} />
        {problem && <p role="alert">{problem}</p>}
        <div data-row="">
          <button disabled={busy}>{busy ? s.working : s.signIn}</button>
          <button type="button" disabled={busy} onClick={() => { setInfo(true) }}>{s.device}</button>
        </div>
      </form>}
  </main>
}

function field(data: FormData, key: string) {
  const value = data.get(key)
  return typeof value === 'string' ? value : ''
}

function Fields({ address, change }: { address: string; change: (value: string) => void }) {
  return <>
    <label data-row="">{s.address}
      <input id="address" type="url" required disabled={!!proxyOrigin} value={address}
        placeholder="https://media.example.com" onInput={event => { change(event.currentTarget.value) }} />
    </label>
    {/^http:/i.test(address.trim()) && <aside>{s.http}</aside>}
    <label data-row="">{s.username}<input name="username" required autoComplete="username" /></label>
    <label data-row="">{s.password}<input type="password" name="password" required autoComplete="off" /></label>
    <label data-row=""><input type="checkbox" name="stay" defaultChecked={document.documentElement.dataset.platform !== 'browser'} /> {s.remember}</label>
  </>
}
