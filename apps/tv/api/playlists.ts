import * as v from 'valibot'
import { catalog, entries, pageSize } from './catalog.ts'
import { endpoints as api } from './endpoints.ts'
import type { transport } from './transport.ts'
import type { Definition } from './playlistRules.ts'

const named = { id: v.string(), name: v.string() }
const playlist = v.object({ ...named, rules: v.unknown(), sorts: v.exactOptional(v.nullable(v.string())) })
export type SavedList = v.InferOutput<typeof playlist>

export function playlists(client: ReturnType<typeof transport>) {
  const { read, request } = client
  return {
    list: () => read(v.array(playlist), api.playlists),
    get: (id: string) => read(playlist, api.playlist, { id }),
    genres: catalog(client).genres,
    items: (id: string, offset: number) => read(entries, api.playlistItems, {
      id, query: `?offset=${String(offset)}&limit=${String(pageSize)}`,
    }),
    create: (body: Definition) => read(playlist, api.createPlaylist, { body }),
    update: (id: string, body: Definition) => read(playlist, api.updatePlaylist, { id, body }),
    remove: (id: string) => request(api.deletePlaylist, { id }),
  }
}

export type Playlists = ReturnType<typeof playlists>
