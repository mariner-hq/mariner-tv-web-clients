import { catalog } from '../api/catalog.ts'
import { collections } from '../api/collections.ts'
import { discovery } from '../api/discovery.ts'
import { playback } from '../api/playback.ts'
import { playlists } from '../api/playlists.ts'
import type { transport } from '../api/transport.ts'

export function viewer(client: ReturnType<typeof transport>) {
  return {
    catalog: catalog(client), groups: collections(client), lists: playlists(client),
    discovery: discovery(client), media: playback(client), image: client.image,
  }
}

export type Viewer = ReturnType<typeof viewer>
