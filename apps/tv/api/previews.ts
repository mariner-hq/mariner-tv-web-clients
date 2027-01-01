import * as v from 'valibot'
import * as endpoints from './operations.ts'
import type { SharedMedia } from './playback.ts'

const n = v.number()
const manifest = v.object({
  thumb_width: n, thumb_height: n, tile_columns: n, tile_rows: n,
  frames: v.array(v.object({ t: n, x: n, y: n })),
})

export async function thumbnails({ client }: SharedMedia, id: string, active: () => boolean) {
  const data = await client.read(manifest, endpoints.frames, { id })
  const { thumb_width: w, thumb_height: h, frames, tile_columns, tile_rows } = data
  const width = w * tile_columns
  const height = h * tile_rows
  if (![w, h, tile_columns, tile_rows].every(value => Number.isSafeInteger(value) && value > 0)) return
  // Avoid allocating large decoded sprite sheets on older televisions.
  if (!active() || !frames.length || width * height > 8000000 || Math.max(width, height) > 8192) return
  const response = await client.request(endpoints.sprite, { id })
  const blob = await client.timed(response.blob())
  if (blob.type !== 'image/jpeg' || blob.size > 4000000) return
  return { w, h, width, height, frames, blob }
}
