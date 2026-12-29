import { useLayoutEffect, useState } from 'preact/hooks'
import { CollectionEditor } from '../collections/CollectionEditor.tsx'
import { PlaylistEditor } from '../playlists/PlaylistEditor.tsx'
import { strings as s } from '../strings.ts'
import type { Edit, Navigation } from './navigation.ts'
import type { Viewer } from './viewer.ts'

interface Props {
  viewer: Viewer
  nav: Navigation
  action: Edit
}

function Confirm({ viewer, nav, action }: Props) {
  const [failed, fail] = useState(false)
  const [saving, save] = useState(false)
  useLayoutEffect(() => { document.querySelector<HTMLButtonElement>('[data-row=confirm] button')?.focus() }, [])
  if (!('target' in action)) return null
  const { target } = action
  const remove = action.kind === 'remove'
  const label = remove ? s.removeGroup : target.kind === 'playlist' ? s.deleteList : s.deleteGroup
  const commit = async () => {
    if (nav.busy.current) return
    nav.busy.current = true
    save(true)
    fail(false)
    try {
      if (remove) await viewer.groups.removeItem(action.collection.id, target.id)
      else if (target.kind === 'playlist') await viewer.lists.remove(target.id)
      else await viewer.groups.remove(target.id)
      nav.done(target.id, target.title)
    } catch {
      fail(true)
    } finally {
      nav.busy.current = false
      save(false)
    }
  }
  return <section class="confirm">
    <h1>{label}?</h1>
    <h2>{target.title}</h2>
    {remove && <strong>{action.collection.title}</strong>}
    <p>{s.safe}</p>
    {failed && <p role="alert">{s.changeFailed}</p>}
    <div data-row="confirm">
      <button onClick={nav.back}>{s.cancel}</button>
      <button onClick={() => { void commit() }} aria-busy={saving}>{saving ? s.working : label}</button>
    </div>
  </section>
}

export function Editor(props: Props) {
  const { viewer, nav, action } = props
  if (action.kind === 'playlist') {
    return <PlaylistEditor api={viewer.lists} id={action.id} done={nav.done} cancel={nav.back} />
  }
  if (action.kind === 'collection') {
    return <CollectionEditor api={viewer.groups} id={action.id} item={action.item} done={nav.done} cancel={nav.back} />
  }
  return <Confirm {...props} />
}
