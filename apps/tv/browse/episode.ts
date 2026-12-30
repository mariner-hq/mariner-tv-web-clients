import { suggestedEpisode } from '../../../packages/home/index.ts'
import { itemCard, type View } from './cards.ts'
import type { Viewer } from './viewer.ts'

export async function episodeAction(viewer: Viewer, view: View, active: () => boolean) {
  const { catalog, media } = viewer
  const seasons = view.seasons ?? []
  await media.saved()
  if (!active()) return
  const feed = await catalog.suggestions().catch(() => undefined)
  const suggested = feed && suggestedEpisode(feed, seasons)
  if (suggested) return itemCard(suggested)
  if (view.firstEpisode) return view.firstEpisode
  return firstAvailable(catalog, seasons, active)
}

async function firstAvailable(catalog: Viewer['catalog'], seasons: string[], active: () => boolean) {
  for (const id of seasons) {
    let offset = 0
    for (;;) {
      if (!active()) return
      const { items, total } = await catalog.episodes(id, offset)
      const first = items.find(item => item.missing_since == null)
      if (first) return itemCard(first)
      offset += items.length
      if (!items.length || offset >= total) break
    }
  }
  return undefined
}
