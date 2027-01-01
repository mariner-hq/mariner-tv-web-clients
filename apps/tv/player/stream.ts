import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { resumePoint } from '../../../packages/playback/index.ts'
import type { Playback } from '../api/playback.ts'
import type { Reader } from './seek.ts'
import type { ResumeMode } from '../api/preferences.ts'
import { attach, type Quality } from './hls.ts'
import { attachNative } from './native.ts'
import { probe, type Technical } from '../api/technical.ts'

export interface Selection { id: string; title: string; mode: ResumeMode; resume?: number; season?: string | undefined }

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

// A late probe can populate the menu but must never replace a playing reader.
async function initialInfo(api: Playback, id: string) {
  let timer: number | undefined
  const timeout = new Promise<undefined>(resolve => { timer = window.setTimeout(resolve, 600) })
  try { return await Promise.race([probe(api.client, id), timeout]) }
  catch { return undefined }
  finally { window.clearTimeout(timer) }
}

function preferredAudio(info?: Technical) {
  const index = info?.preferred_audio_index
  if (!info?.hls_audio_selection || index == null || !Number.isSafeInteger(index) || index < 0) return
  if (info.audio_tracks.length > 1 && info.audio_tracks.some(t => t.track_index === index)) return index
  return undefined
}

interface Request { at: number | undefined; paused: boolean; native: boolean }

function useSound() {
  const [audio, select] = useState<number>()
  const previous = useRef<{ audio: number | undefined }>()
  const [reverted, report] = useState(false)
  useEffect(() => {
    if (!reverted) return
    const timer = window.setTimeout(() => { report(false) }, 5000)
    return () => { window.clearTimeout(timer) }
  }, [reverted])
  function change(index?: number) {
    previous.current ??= { audio }
    report(false)
    select(index)
  }
  const confirmed = () => { previous.current = undefined }
  function rollback() {
    if (!previous.current) return false
    select(previous.current.audio)
    confirmed()
    report(true)
    return true
  }
  return { audio, select, rollback, change, confirmed, reverted }
}

function useRequest() {
  const [request, start] = useState<Request>({ at: undefined, paused: false, native: true })
  const [failed, fail] = useState(false)
  const [denied, deny] = useState(false)
  const renewed = useRef(false)
  function reload(at?: number, paused = false, native = false) {
    renewed.current = denied
    deny(false)
    fail(false)
    start({ at, paused, native: native || denied })
  }
  function reject() { deny(true); fail(true) }
  function expired(at: number, paused: boolean) {
    if (renewed.current) { reject(); return }
    renewed.current = true
    start({ at, paused, native: true })
  }
  return { request, reload, failed, fail, denied, reject, expired }
}

export function useStream(api: Playback, selection: Selection, video: HTMLVideoElement | null) {
  const { request, reload, failed, fail, denied, reject, expired } = useRequest()
  const [stream, setStream] = useState<Reader>()
  const [quality, update] = useState<Quality>()
  const [bitmap, burn] = useState<string>()
  const { audio, select, rollback, ...sound } = useSound()
  const [hdr, setHdr] = useState(false)
  const launch = useLaunch(api, selection)
  const preferred = useRef<string | undefined>(undefined)
  useLayoutEffect(() => {
    if (!video || failed) return
    let active = true
    let stop: (() => void) | undefined
    const failure = () => {
      if (!active) return
      if (rollback()) reload(request.at, !video.autoplay, true)
      else fail(true)
    }
    const id = selection.id
    const metadata = request.native && !bitmap && !hdr ? initialInfo(api, id) : undefined
    void Promise.all([launch.position(request.at), metadata]).then(([at, info]) => {
      if (!active) return
      const initial = request.at === undefined ? preferredAudio(info) : undefined
      if (initial !== undefined && audio === undefined) { select(initial); return }
      if (info && launch.write.current && api.client.base.startsWith('https:')) {
        stop = attachNative(api, video, { id, at, info, audio }, {
          started: setStream, replace: target => { reload(target, !video.autoplay) },
          denied: reject, expired: target => { expired(target, !video.autoplay) },
        })
      } else stop = attach(api, video, id, Promise.resolve(at), { bitmap, audio, hdr }, setStream, failure, { preferred, update })
    }, failure)
    return () => {
      active = false
      stop?.()
      update(undefined)
      setStream(undefined)
    }
  }, [api, selection, video, request, failed, bitmap, audio, hdr])
  return { stream, failed, denied, reload, fail, request, quality, bitmap, burn, launch, audio, ...sound, hdr, setHdr }
}
