import { useCallback, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { mediaKeys, remoteCode } from '../remote.ts'
import type { useSession } from './session.ts'

type Session = ReturnType<typeof useSession>

function hold(video: HTMLVideoElement | null) {
  if (!video) return
  // pause() alone cannot cancel autoplay before the reader attaches its source.
  video.autoplay = false
  video.pause()
}

function useSuspend(video: HTMLVideoElement | null, request: Session['request']) {
  useLayoutEffect(() => {
    if (!video) return
    video.autoplay = !request.paused && !document.hidden
    const pause = () => { hold(video) }
    const background = () => { if (document.hidden) pause() }
    document.addEventListener('visibilitychange', background)
    video.addEventListener('playing', background)
    window.addEventListener('pagehide', pause)
    return () => {
      document.removeEventListener('visibilitychange', background)
      video.removeEventListener('playing', background)
      window.removeEventListener('pagehide', pause)
    }
  }, [video, request])
}

function quietActions(actions: Map<number, () => void>, seek: (delta: number) => void, toggle: () => void,
  focus: { current: HTMLElement | null }) {
  actions.set(38, () => { focus.current = document.querySelector('.timeline input') })
  actions.set(40, () => { focus.current = document.querySelector('.hud button') })
  actions.set(37, () => { seek(-10) })
  actions.set(39, () => { seek(10) })
  actions.set(13, () => {
    const skip = document.querySelector<HTMLButtonElement>('.quiet .intro')
    if (skip) skip.click()
    else toggle()
  })
}

function listen(actions: Map<number, () => void>, reveal: () => void, stopped: boolean, drawer: boolean) {
  const key = (event: KeyboardEvent) => {
    const code = remoteCode(event)
    if (event.repeat && code === 13) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    reveal()
    if (stopped && code !== 413) return
    if (drawer && code === 32) return
    const action = actions.get(code)
    if (!action) return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (!event.repeat) action()
  }
  document.addEventListener('keydown', key, true)
  return () => { document.removeEventListener('keydown', key, true) }
}

function useVisibility(pinned: boolean) {
  const [hidden, hide] = useState(false)
  const timer = useRef<number>()
  const reveal = useCallback(() => {
    hide(false)
    window.clearTimeout(timer.current)
    if (!pinned) timer.current = window.setTimeout(() => { hide(true) }, 3000)
  }, [pinned])
  useLayoutEffect(() => {
    reveal()
    return () => { window.clearTimeout(timer.current) }
  }, [reveal])
  return { reveal, hidden: hidden && !pinned }
}

export function useControls(video: HTMLVideoElement | null, close: () => void, session: Session, waiting: boolean) {
  useSuspend(video, session.request)
  const { stream, warning, ended, failed } = session
  const current = useRef(session)
  current.current = session
  const [drawer, pin] = useState(false)
  const focus = useRef<HTMLElement | null>(null)
  const [paused, pause] = useState(true)
  const [scrubbing, scrub] = useState(false)
  const { reveal, hidden } = useVisibility(waiting || !stream || warning || ended || failed || drawer || paused || scrubbing)
  useLayoutEffect(() => mediaKeys(window), [])
  const play = () => {
    if (!video || document.hidden) return
    video.autoplay = true
    if (video.src) void video.play().catch(() => { pause(true) })
  }
  const toggle = () => { if (video?.paused) play(); else hold(video) }
  useLayoutEffect(() => {
    const seek = (delta: number) => { current.current.seek(current.current.position + delta) }
    // A pending autoplay still reports paused until the decoder has enough data.
    const playPause = () => {
      if (video?.autoplay && video.readyState < video.HAVE_FUTURE_DATA) hold(video)
      else toggle()
    }
    const actions = new Map<number, () => void>([
      [415, play], [19, () => { hold(video) }], [413, close], [10252, playPause], [32, playPause],
      [412, () => { seek(-10) }], [417, () => { seek(10) }],
    ])
    if (hidden) quietActions(actions, seek, toggle, focus)
    return listen(actions, reveal, ended || failed, drawer)
  }, [hidden, ended, failed, drawer, video, close, reveal])
  return { reveal, pause, toggle, paused, scrub, hidden, pin, focus }
}
