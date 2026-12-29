import * as v from 'valibot'
import { endpoints as api } from './endpoints.ts'
import type { transport } from './transport.ts'

const group = v.object({ id: v.string(), name: v.string(), item_count: v.number() })
const collection = v.object({ ...group.entries, contains_target: v.exactOptional(v.nullable(v.boolean())) })

export type Collection = v.InferOutput<typeof collection>
export interface Target { id: string; kind: 'item' | 'show' }

export function collections({ read, request }: ReturnType<typeof transport>) {
  return {
    list: () => read(v.array(group), api.collections),
    choices: (target: Target) => read(v.array(collection), api.collections, {
      query: `?contains_${target.kind}_id=${encodeURIComponent(target.id)}`,
    }),
    detail: (id: string) => read(collection, api.collectionDetail, { id }),
    create: (name: string) => read(collection, api.createCollection, { body: { name } }),
    rename: (id: string, name: string) => read(collection, api.updateCollection, { id, body: { name } }),
    remove: (id: string) => request(api.deleteCollection, { id }),
    add: (id: string, target: Target) => request(api.addCollectionItem, {
      id, body: target.kind === 'show' ? { show_id: target.id } : { media_item_id: target.id },
    }),
    removeItem: (id: string, itemId: string) => request(api.removeCollectionItem, { id, child: itemId }),
  }
}

export type Collections = ReturnType<typeof collections>
