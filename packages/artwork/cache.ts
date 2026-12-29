interface Entry {
  ready: Promise<string | undefined>
  users: number
}

export function artworkCache(load: (path: string) => Promise<string>, dispose: (url: string) => void, limit = 48) {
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
    const entry = entries.get(path) ?? {
      users: 0,
      ready: Promise.resolve().then(() => load(path)).catch(() => {
        if (entries.get(path) === entry) entries.delete(path)
        return undefined
      }),
    }
    entries.delete(path)
    entries.set(path, entry)
    entry.users++
    trim()
    let released = false
    return {
      ready: entry.ready,
      release() {
        if (released) return
        released = true
        entry.users--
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
