# TV client ownership

One Preact shell runs in the browser, on Samsung Tizen and on LG webOS.
The build emits local classic scripts targeting Chromium 53. Shared packages
make decisions without browser or Node globals. The TV app owns rendering,
remote input, storage, network requests and video events.

```text
main.tsx → sign-in or restored session → Browser → viewer
                                         ├─ navigation, pages and artwork
                                         ├─ discovery, account and list editors
                                         ├─ solo player ───┐
                                         └─ room player ───┴─ Theater.js → video

TV screens → shared packages (decisions)
TV screens → API clients → transport → active Mariner server
```

## Source map

| Start here | Responsibility |
|---|---|
| [Shell](../apps/tv/main.tsx) and [deferred screens](../apps/tv/deferred.tsx) | Session lifetime, loading local scripts and styles, retry after failure |
| [Browser](../apps/tv/browse/Browser.tsx) and [viewer](../apps/tv/browse/viewer.ts) | Routes, focus, page cache and per-viewer clients |
| [Solo player](../apps/tv/player/) and [rooms](../apps/tv/party/) | Reader lifetime, video events, room events and shared controls |
| [API](../apps/tv/api/) | [Contract](contracts.md), response validation and origin checks. Only `transport.ts` sends requests. |
| [Shared packages](../packages/) | Artwork, home, navigation, captions, playback, progress and room policies |
| [Screen bundles](../scripts/screens.mjs) and [architecture checks](../scripts/architecture.mjs) | Shared exports and permitted dependencies |

See the [module rules](../.agents/decisions/001-modules.md) and
[shell decision](../.agents/decisions/002-shell.md) for enforcement.

## Failure cases

| Action | Decision | Host integration | Failure to exercise |
|---|---|---|---|
| Sign in, switch accounts | API session and origin checks | Shell storage and deferred sign-in | Restored token sent to a different server |
| Browse and return | Home ordering, focus, artwork retention | Browser routes, viewer cache and poster worker | A stale result replaces a newer page |
| Edit a list | API rule decoding and validation | Collection and playlist editors | Unsupported rules lost on save |
| Resume or seek | Playback timeline, checkpoint policy | Player events and serialized API writes | A previous launch overwrites a newer one |
| Enable captions | Language and forced-track preferences | Track discovery, text cues and stream restart | Automatic selection restarts video |
| Join a room | Shared clock and drift correction | Event stream, visibility and video adapter | A guest starts an independent reader |
| Sign out | Viewer lifetime | Shell unmount, transport and artwork disposal | A later viewer sees earlier artwork |

<a id="review-at-020"></a>

## Solo and shared playback

Solo playback and Watch Together load the same local `Theater.js` before
their screen script. It owns the HLS loader, captions, timeline and common
controls. The screen boundary still limits rooms to the shared player
exports. Sharing the bundle adds a local script read on first use and
avoids loading the same code twice when viewers switch modes.

The viewer creates one preferences client and one progress queue. Rooms
receive the transport and preferences and report pending Leave requests.
The server saves the departing viewer’s position during Leave. Home and
solo resume reads wait for that request to settle. The solo screen creates its
reader controls on demand and uses the viewer’s queue, so returning Home
can still wait for the final save. The architecture check rejects runtime
imports of solo playback and progress from room code.

The deferred solo player requests a grant only over HTTPS with a versioned
progress writer. The grant adapter validates the item-specific relative
URL and keeps it in memory. Management calls use the account bearer;
media GET and HEAD use only the grant. Older servers use authenticated HLS.

`packages/delivery` matches probed SDR sources with mono or stereo
audio against native `canPlayType` results. The video level is a
decoder requirement estimated from frame dimensions and rate; the server
does not report the encoded level. Ambiguous probes, HDR, high bit depth,
and subtitle burn-in stay on HLS. An explicit audio index requires remux
or HLS. Use the server's preferred index at launch; metadata arriving
after 600 ms may populate the menu without replacing playback. An explicit
switch can roll back once until the replacement reaches `canplay`.
A seek outside a growing
remux checks for a finalized Range source on demand. While the stream is
sequential, only `start_seconds` changes and local time starts at zero.
Watch Together always uses its server-owned reader.

The player renews the same grant on the server's schedule, including during
pause, and revokes on teardown. Native media errors hide HTTP status, so
the player checks the grant URL with HEAD. A grant 401 permits one
fresh grant at the current position. Denial stops playback. Delivery failure
allows authenticated HLS within the same launch.

With versioned sync, a connection failure or HTTP 502, 503 or 504 after
the player closes can leave the last write unconfirmed. The queue retries
that new write once with the same mutation ID, viewer, launch, revision and
position. Home waits for this attempt. Conflicts stop the writer, and legacy
servers receive no automatic exit retry. Closing the TV app can interrupt
the queue; no pending viewing history is stored on the device.

<a id="review-before-10000-lines"></a>

## Ownership review at 9,995 production lines

Native delivery and session pagination brought the client close to its
10,000-line checkpoint. The grant adapter replaces the provisional provider.
Both session views share one page reader. Direct Play and remux share one
decoder adapter; progress and launch ownership stay above all solo readers.
Moving technical probes out of startup reduced initial JavaScript from
102,352 to 102,142 bytes; CSS stayed at 31,446 bytes. Media Info and Theater
bundle the parser separately but share a per-client cache. The browser
journey checks for one request across both. The [LG fixture](device-testing.md) measured a 236 ms
native seek; the grant exchange has no device timing yet. Keep the current
limits. Before further expansion, review repeated screen loading and
request lifecycle code for consolidation.

The follow-up moved translated screen text into the existing local language
packs and checks their keys and choice counts together. English remains
available when a pack fails. API operations are named exports so each
screen includes only its requests. The packaged shell now starts with
99,397 bytes of JavaScript and unchanged CSS. Production TypeScript fell
to 9,784 lines. Device latency has not been remeasured.

The season browser reuses the viewer's catalog and the player's drawer.
Only opening it reads the season and its episode pages. Playback sync
owns batch validation; a read never advances the catalog revision. Closing
the drawer stops page discovery and leaves the active reader untouched.
English fallback data now lives with each screen and is checked alongside
the five deferred translations. With these changes the shell starts with
100,536 bytes of JavaScript and 31,446 bytes of CSS.

## State lifetimes

- Navigation remembers a route, focus and spotlight selection per visit.
  A visit links to its predecessor. Opening a title or pressing Back
  takes constant time in the depth of the history. Only inactive tabs keep
  a separate reference. Reselecting a tab drops its old history. This
  preserves every Back step; memory still grows with the number of visits
  until the viewer goes back, resets the tab or signs out. A browser journey
  follows eight film-to-person round trips across a tab change and back.
- The viewer cache retains up to twelve metadata pages for twenty seconds.
  The transport revision separates reads across mutations. Wake invalidates
  the cache and any outstanding page loads. Home refreshes the feed; movie
  and episode details refresh only the playback state. Artwork has its own
  lifetime and budget.
- The viewer owns progress ordering across reader replacements and room
  departure. The deferred solo player creates a writer for each launch.
  If a save remains unconfirmed after exit, the viewer keeps its original
  request in memory for up to 16 titles, oldest evicted first. Relaunch
  reconciles that request before asking for a new launch and position.
  Signing out or closing the app discards outstanding requests.
  Checkpoint timing stays in the shared progress package. A canceled launch
  checks the screen lifetime before claiming playback after an async read.
