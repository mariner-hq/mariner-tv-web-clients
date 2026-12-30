import { useEffect, useState } from 'preact/hooks'
import type { SharedMedia } from '../api/playback.ts'
import { thumbnails } from '../api/previews.ts'

type Sheet = NonNullable<Awaited<ReturnType<typeof thumbnails>>>

export function Preview({ api, id, time }: { api: SharedMedia; id: string; time: number | undefined }) {
  const [sheet, set] = useState<{ data: Sheet; url: string }>()
  const [requested, request] = useState(false)
  const visible = time !== undefined
  useEffect(() => {
    if (visible && !requested) request(true)
  }, [visible, requested])
  useEffect(() => {
    if (!requested) return
    let active = true
    let url = ''
    void thumbnails(api, id, () => active).then(data => {
      if (!data || !active) return
      url = URL.createObjectURL(data.blob)
      set({ data, url })
    }).catch(() => undefined)
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [api, id, requested])
  if (!sheet || time === undefined) return null
  const { frames, w, h: frameHeight, width, height } = sheet.data
  let low = 0
  let high = frames.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if ((frames[mid]?.t ?? Infinity) <= time) low = mid + 1
    else high = mid
  }
  const frame = frames[low - 1]
  if (!frame) return null
  const size = (px: number) => `${String(px * 12 / w)}rem`
  return <div class="seek-frame" aria-hidden="true" style={{
    width: size(w), height: size(frameHeight), backgroundImage: `url(${sheet.url})`,
    backgroundSize: `${size(width)} ${size(height)}`, backgroundPosition: `${size(-frame.x)} ${size(-frame.y)}`,
  }} />
}
