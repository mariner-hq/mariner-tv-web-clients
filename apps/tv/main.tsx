import { render } from 'preact'
import { useEffect, useLayoutEffect, useState } from 'preact/hooks'
import { logout, remember, restore, savedSession, type Session } from './api/session.ts'
import { RequestError } from './api/transport.ts'
import { focusControl, listenRemote } from './remote.ts'
import { SignIn } from './SignIn.tsx'
import { spanish, strings as s } from './strings.ts'

function App() {
  const [saved, setSaved] = useState(savedSession)
  const [session, setSession] = useState<Session>()
  const [address, setAddress] = useState(saved?.origin ?? '')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(!!saved)
  function connected(value: Session, notice = '') {
    setSession(value)
    setAddress(value.origin)
    setMessage(notice)
    setBusy(false)
  }
  function clear(notice = '') {
    remember()
    setSaved(undefined)
    setSession(undefined)
    setMessage(notice)
    setBusy(false)
  }
  useEffect(() => {
    if (!saved || !busy || session) return
    void restore(saved).then(value => { connected(value) }, (error: unknown) => {
      if (error instanceof RequestError && error.status === 401) clear(s.expired)
      else setBusy(false)
    })
  }, [saved, busy, session])

  function signOut() {
    if (!session) return
    remember()
    setSaved(undefined)
    setSession(undefined)
    setBusy(true)
    void logout(session).then(() => { clear() }, () => { clear(s.localOnly) })
  }
  if (busy) return <main class="welcome" role="status">{s.working}</main>
  if (session) return <Account session={session} message={message} signOut={signOut} />
  if (saved) return <Unavailable retry={() => { setBusy(true) }} forget={() => { clear() }} />
  return <SignIn initial={address} message={message} connected={connected} />
}

function Unavailable({ retry, forget }: { retry: () => void; forget: () => void }) {
  useLayoutEffect(() => {
    focusControl(document.querySelector('button'))
    return listenRemote(() => false)
  }, [])
  return <main class="welcome"><section><p role="alert">{s.offline}</p>
    <div data-row=""><button onClick={retry}>{s.retry}</button><button onClick={forget}>{s.change}</button></div>
  </section></main>
}

function Account({ session, message, signOut }: { session: Session; message: string; signOut: () => void }) {
  const [contrast, setContrast] = useState(session.user.profile.theme_id === 'high-contrast')
  useLayoutEffect(() => {
    focusControl(document.querySelector('button'))
    return listenRemote(() => false)
  }, [])
  return <main class={contrast ? 'welcome contrast' : 'welcome'}><section>
    <h1>{session.user.profile.display_name}</h1><p>{session.origin}</p>
    {message && <p role="alert">{message}</p>}
    <div data-row=""><button onClick={() => { setContrast(!contrast) }}>{contrast ? s.dark : s.contrast}</button>
      <button onClick={signOut}>{s.signOut}</button></div>
  </section></main>
}

document.documentElement.lang = spanish ? 'es' : 'en'
render(<App />, document.body)
