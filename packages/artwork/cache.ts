interface Entry {
  ready: Promise<string | undefined>
  users: number
  cancel?: () => void
}

type Load = (path: string, onCancel: (cancel: () => void) => void) => Promise<string>

function create(path: string, entries: Map<string, Entry>, load: Load) {
  const entry: Entry = {
    users: 0,
    // Mark pending even before the loader registers its cancellation callback.
    cancel: () => undefined,
    ready: Promise.resolve().then(() => entry.users ? load(path, cancel => {
      if (entry.users) entry.cancel = cancel
      else cancel()
    }) : undefined).then(url => {
      delete entry.cancel
      return url
    }).catch(() => {
      delete entry.cancel
      if (entries.get(path) === entry) entries.delete(path)
      return undefined
    }),
  }
  return entry
}

export function artworkCache(load: Load, dispose: (url: string) => void, limit = 48) {
  const entries = new Map<string, Entry>()

  function discard(entry: Entry) {
    void entry.ready.then(url => {
      if (url !== undefined) dispose(url)
    })
  }

  // Visible images can temporarily exceed the budget; trim again on release.
  function trim() {
    if (entries.size <= limit) return
    for (const [path, entry] of entries) {
      if (entry.users) continue
      entries.delete(path)
      discard(entry)
      if (entries.size <= limit) break
    }
  }

  function acquire(path: string) {
    const entry = entries.get(path) ?? create(path, entries, load)
    entries.delete(path)
    entries.set(path, entry)
    entry.users++
    trim()
    let released = false
    return {
      ready: entry.ready,
      release(corrupt = false) {
        if (released) return
        released = true
        entry.users--
        if (corrupt && entries.get(path) === entry) entries.delete(path)
        if (!entry.users && entry.cancel) {
          if (entries.get(path) === entry) entries.delete(path)
          entry.cancel()
        }
        if (!entry.users && entries.get(path) !== entry) discard(entry)
        else trim()
      },
    }
  }

  function clear() {
    for (const entry of entries.values()) {
      if (!entry.users) discard(entry)
    }
    entries.clear()
  }
  return { acquire, clear }
}
