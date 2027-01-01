import { render } from 'preact'
import { useEffect, useLayoutEffect, useState } from 'preact/hooks'
import { logout, remember, restore, savedSession, type Session } from './api/session.ts'
import { RequestError } from './api/transport.ts'
import { focusControl, listenRemote } from './remote.ts'
import { Welcome } from './deferred.tsx'
import { Browser } from './browse/Browser.tsx'
import { strings as s } from './strings.ts'
import { switchLanguage } from './language.ts'
import { ExitPrompt } from './ExitPrompt.tsx'

function App() {
  const [saved, setSaved] = useState(savedSession)
  const [session, setSession] = useState<Session>()
  const [address, setAddress] = useState(saved?.origin ?? '')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(!!saved)
  const [language, setLanguage] = useState(document.documentElement.lang)
  useLayoutEffect(() => {
    const changed = () => { setLanguage(document.documentElement.lang) }
    window.addEventListener('mariner-language', changed)
    return () => { window.removeEventListener('mariner-language', changed) }
  }, [])
  function connected(value: Session, notice = '') {
    setSession(value)
    setAddress(value.origin)
    setMessage(notice)
    setBusy(false)
  }
  function clear(notice = '', mayRestore = false) {
    switchLanguage('')
    const removed = remember()
    setSaved(undefined)
    setSession(undefined)
    setMessage(!removed && mayRestore ? s.logoutFailed : notice)
    setBusy(false)
  }
  useEffect(() => {
    if (!saved || !busy || session) return
    void restore(saved).then(value => { connected(value) }, (error: unknown) => {
      if (error instanceof RequestError && error.status === 401) clear(s.expired)
      else setBusy(false)
    })
  }, [saved, busy, session])

  function signOut(result?: 'revoked') {
    if (!session) return
    if (result === 'revoked') { clear(); return }
    remember()
    setSaved(undefined)
    setSession(undefined)
    setBusy(true)
    void logout(session).then(() => { clear() }, () => { clear(s.localOnly, true) })
  }
  if (busy) return <main class="welcome" role="status">{s.working}</main>
  if (session) return <Browser language={language} session={session} message={message} signOut={signOut} expire={() => { clear(s.expired) }} />
  if (saved) return <Unavailable retry={() => { setBusy(true) }} forget={() => { clear('', true) }} />
  return <Welcome initial={address} message={message} connected={connected} />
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

switchLanguage('')
render(<><App /><ExitPrompt /></>, document.body)
