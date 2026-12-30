import { catalog } from '../api/catalog.ts'
import { collections } from '../api/collections.ts'
import { discovery } from '../api/discovery.ts'
import { preferences } from '../api/preferences.ts'
import { progress } from '../api/progress.ts'
import { playlists } from '../api/playlists.ts'
import { identity } from '../api/session.ts'
import type { transport } from '../api/transport.ts'
import { recentPages } from './recentPages.ts'

export function viewer(client: ReturnType<typeof transport>, viewerId: string) {
  const shared = { client, preferences: preferences(client) }
  return {
    pages: recentPages(client),
    identity: identity(client, viewerId),
    catalog: catalog(client), groups: collections(client), lists: playlists(client),
    discovery: discovery(client), image: client.image,
    shared, media: { ...shared, ...progress(client, viewerId) },
  }
}

export type Viewer = ReturnType<typeof viewer>
