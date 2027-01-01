import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { resumePoint } from '../../../packages/playback/index.ts'
import type { Playback } from '../api/playback.ts'
import type { Reader } from './seek.ts'
import type { ResumeMode } from '../api/preferences.ts'
import { attach, type Quality } from './hls.ts'
import { attachNative } from './native.ts'

export interface Selection { id: string; title: string; mode: ResumeMode; resume?: number }

// Changing tracks or seeking may replace the reader, but keeps the same launch.
function useLaunch(api: Playback, selection: Selection) {
  const launch = useRef<ReturnType<Playback['launch']>>()
  const active = useRef(true)
  useLayoutEffect(() => () => { active.current = false }, [])
  const write = useRef<Parameters<Playback['save']>[3]>()
  async function position(at?: number) {
    launch.current ??= api.launch(selection.id, () => active.current).catch((error: unknown) => {
      launch.current = undefined
      throw error
    })
    const result = await launch.current
    write.current = result?.write
    if (at !== undefined) return at
    if (selection.mode === 'restart') return 0
    if (result) return resumePoint(result.state)
    return selection.resume ?? resumePoint(await api.state(selection.id))
  }
  return { position, write, replay: () => { launch.current = undefined } }
}

export function useStream(api: Playback, selection: Selection, video: HTMLVideoElement | null) {
  const [request, start] = useState<{ at: number | undefined; paused: boolean }>({ at: undefined, paused: false })
  const [stream, setStream] = useState<Reader>()
  const [failed, fail] = useState(false)
  const [denied, deny] = useState(false)
  const renewed = useRef(false)
  const [quality, update] = useState<Quality>()
  const [bitmap, burn] = useState<string>()
  const [audio, select] = useState<number>()
  const [hdr, setHdr] = useState(false)
  const launch = useLaunch(api, selection)
  const preferred = useRef<string | undefined>(undefined)
  useLayoutEffect(() => {
    if (!video || failed) return
    const position = launch.position(request.at)
    let active = true
    let stop: (() => void) | undefined
    const reject = () => { if (active) fail(true) }
    if (api.client.base.startsWith('https:') && (request.at === undefined || renewed.current) && !bitmap && audio === undefined && !hdr) {
      void position.then(at => {
        if (!active) return
        if (!launch.write.current) { reload(at, !video.autoplay); return }
        stop = attachNative(api, video, selection.id, at, {
          started: setStream, replace: target => { reload(target, !video.autoplay) },
          denied: () => { deny(true); fail(true) },
          expired: target => {
            if (renewed.current) { deny(true); fail(true); return }
            renewed.current = true
            start({ at: target, paused: !video.autoplay })
          },
        })
      }, reject)
    } else stop = attach(api, video, selection.id, position, { bitmap, audio, hdr }, setStream, reject, { preferred, update })
    return () => {
      active = false
      stop?.()
      update(undefined)
      setStream(undefined)
    }
  }, [api, selection, video, request, failed, bitmap, audio, hdr])
  function reload(at?: number, paused = false) {
    renewed.current = denied
    deny(false)
    fail(false)
    start({ at, paused })
  }
  return { stream, failed, denied, reload, fail, request, quality, bitmap, burn, launch, audio, select, hdr, setHdr }
}
