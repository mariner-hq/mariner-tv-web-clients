import { useLayoutEffect, useState } from 'preact/hooks'
import { login, remember, type Session } from './api/session.ts'
import { proxyOrigin, RequestError, serverOrigin } from './api/transport.ts'
import { focusControl, listenRemote } from './remote.ts'
import { strings as s } from './strings.ts'
import { Connect } from './deferred.tsx'
import { Icon } from './Icon.tsx'
import { audioFormats, videoFormats } from './mediaSupport.ts'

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

function useWelcome(busy: boolean) {
  const [info, setInfo] = useState(false)
  const [pairing, pair] = useState('')
  useLayoutEffect(() => {
    if (!busy && !pairing) focusControl(document.querySelector<HTMLElement>(info ? '#back' : 'input:enabled'))
    return listenRemote(() => {
      setInfo(false)
      pair('')
      return info || !!pairing
    })
  }, [busy, info, pairing])
  return { info, setInfo, pairing, pair }
}

export function SignIn({ initial, message, connected }: Props) {
  const [address, setAddress] = useState(proxyOrigin ?? initial)
  const [problem, setProblem] = useState(message)
  const [busy, setBusy] = useState(false)
  const { info, setInfo, pairing, pair } = useWelcome(busy)
  const [stay, persist] = useState(document.documentElement.dataset.platform !== 'browser')

  function validate() {
    try { return serverOrigin(address) } catch {
      setProblem(s.invalid)
      focusControl(document.querySelector<HTMLElement>('#address'))
      return ''
    }
  }
  function accept(session: Session) {
    connected(session, remember(stay ? session : undefined) ? '' : s.storage)
  }
  async function submit(data: FormData) {
    const origin = validate()
    if (!origin) return
    setBusy(true)
    try {
      accept(await login(origin, field(data, 'username').trim(), field(data, 'password')))
    } catch (error) {
      setProblem(loginMessage(error))
      setBusy(false)
    }
  }

  if (pairing) return <main class="welcome approval"><Connect origin={pairing} connected={accept} cancel={() => { pair('') }} /></main>
  return <main class="welcome sign-in">
    <header><img class="mark" src="logo.svg" alt="" /><h1>Mariner</h1><p>{s.tagline}</p></header>
    {info ? <Device close={() => { setInfo(false) }} />
      : <form onSubmit={event => {
        event.preventDefault()
        if (!busy) void submit(new FormData(event.currentTarget))
      }}>
        <Server address={address} change={setAddress} />
        <div data-row="connect"><button type="button" disabled={busy} onClick={() => { pair(validate()) }}>
          <Icon name="quality" />{s.connect}</button></div>
        <label data-row="">{s.username}<input name="username" required autoComplete="username" /></label>
        <label data-row="">{s.password}<input type="password" name="password" required autoComplete="off" /></label>
        <label data-row=""><input type="checkbox" checked={stay} disabled={busy}
          onChange={event => { persist(event.currentTarget.checked) }} /> {s.remember}</label>
        {problem && <p role="alert">{problem}</p>}
        <div data-row="">
          <button disabled={busy}>{busy ? s.working : s.signIn}</button>
          <button type="button" disabled={busy} onClick={() => { setInfo(true) }}>{s.device}</button>
        </div>
      </form>}
  </main>
}

function Device({ close }: { close: () => void }) {
  const formats = [...videoFormats(), ...audioFormats()].filter(([, supported]) => supported)
  return <section>
    <h2>{s.device}</h2>
    <p>Mariner {document.documentElement.dataset.version}</p>
    <p>{navigator.userAgent}</p>
    <p>MSE · MP4: <bdi>{formats.map(([name]) => name).join(' · ') || s.unavailable}</bdi></p>
    <div data-row=""><button id="back" onClick={close}>{s.back}</button></div>
  </section>
}

function field(data: FormData, key: string) {
  const value = data.get(key)
  return typeof value === 'string' ? value : ''
}

function Server({ address, change }: { address: string; change: (value: string) => void }) {
  return <>
    <label data-row="">{s.address}
      <input id="address" type="url" required disabled={!!proxyOrigin} value={address}
        placeholder="https://media.example.com" onInput={event => { change(event.currentTarget.value) }} />
    </label>
    {/^http:/i.test(address.trim()) && <aside>{s.http}</aside>}
  </>
}
