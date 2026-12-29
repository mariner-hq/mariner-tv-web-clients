import { suggestedEpisode } from '../../../packages/home/index.ts'
import { itemCard, type View } from './cards.ts'
import type { Viewer } from './viewer.ts'

export async function episodeAction(viewer: Viewer, view: View, active: () => boolean) {
  const { catalog, media } = viewer
  const seasons = view.seasons ?? []
  await media.saved()
  const feed = await catalog.suggestions().catch(() => undefined)
  const suggested = feed && suggestedEpisode(feed, seasons)
  if (suggested) return itemCard(suggested)
  if (view.firstEpisode) return view.firstEpisode
  for (const id of seasons) {
    let offset = 0
    while (active()) {
      const { items, total } = await catalog.episodes(id, offset)
      const first = items.find(item => item.missing_since == null)
      if (first) return itemCard(first)
      offset += items.length
      if (!items.length || offset >= total) break
    }
  }
  return undefined
}
