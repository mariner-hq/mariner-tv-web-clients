import { render } from 'preact'
import { useLayoutEffect, useState } from 'preact/hooks'
import { focusControl, listenRemote } from './remote.ts'

function Welcome() {
  const [info, setInfo] = useState(false)
  useLayoutEffect(() => {
    focusControl(document.querySelector('button'))
    return listenRemote(() => {
      setInfo(false)
      return info
    })
  }, [info])
  return <main class="welcome">
    <section>
      <img class="mark" src="logo.svg" alt="" />
      <h1>Mariner</h1>
      <p>{info ? navigator.userAgent : 'Your media. Your server. Your rules, forever.'}</p>
      <div data-row="">
        <button onClick={() => { setInfo(!info) }}>{info ? 'Back' : 'Device information'}</button>
        {!info && <button onClick={() => { location.reload() }}>Reload</button>}
      </div>
    </section>
  </main>
}

render(<Welcome />, document.body)
