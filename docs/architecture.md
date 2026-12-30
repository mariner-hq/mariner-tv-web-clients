# TV client ownership

Follow a viewer action from the screen to the owner of the decision.

| Action | Decision | Host integration | Failure to exercise |
|---|---|---|---|
| Sign in, switch accounts | API session and origin checks | Shell storage and deferred sign-in | Restored token sent to a different server |
| Browse and return | Home ordering, focus, artwork retention | Browser routes, viewer cache and poster worker | A stale result replaces a newer page |
| Edit a list | API rule decoding and validation | Collection and playlist editors | Unsupported rules lost on save |
| Resume or seek | Playback timeline, checkpoint policy | Player events and serialized API writes | A previous launch overwrites a newer one |
| Enable captions | Language and forced-track preferences | Track discovery, text cues and stream restart | Automatic selection restarts video |
| Join a room | Shared clock and drift correction | Event stream, visibility and video adapter | A guest starts an independent reader |
| Sign out | Viewer lifetime | Shell unmount, transport and artwork disposal | A later viewer sees earlier artwork |

## Review at 0.2.0

Of 8,394 production TypeScript lines, 8,182 were in the TV application.
The host-free tests covered decisions in four packages. Browser journeys
exercised the application but gave no measure of unvisited code. A passing
operation check proved that a route existed, even if its payload had changed.

The highest-risk coupling was between solo and shared playback. They share
controls and decoding, but only the solo player owns resume writes and
reader disposal. Keep clock, checkpoint and caption decisions independently
testable. Keep video events, network lifetimes and focus in the application.
Enforce the direction of screen dependencies and measure the application
itself. Moving host adapters to increase the package line count would hide
their dependencies.

Solo playback and Watch Together load the same local `Theater.js` before
their screen script. It owns the HLS loader, captions, timeline and common
controls. The screen boundary still limits rooms to the shared player
exports. Loading both modes in one session saves about 17 KiB of JavaScript
compared with bundling these modules twice. Opening only one mode costs one
extra local script read and about 2 KiB more JavaScript overall.

The viewer creates one preferences client and one progress queue. Rooms
receive the transport and preferences and report pending Leave requests.
The server saves the departing viewer’s position during Leave. Home and
solo resume reads wait for that request to settle. The solo screen creates its
reader controls on demand and uses the viewer’s queue, so returning Home
can still wait for the final save. The architecture check rejects runtime
imports of solo playback and progress from room code.

With versioned sync, a connection failure or HTTP 502, 503 or 504 after
the player closes can leave the last write unconfirmed. The queue retries
that new write once with the same mutation ID, viewer, launch, revision and
position. Home waits for this attempt. Conflicts stop the writer, and legacy
servers receive no automatic exit retry. Closing the TV app can interrupt
the queue; no pending viewing history is stored on the device.

## Review before 10,000 lines

At 9,115 production TypeScript lines, the three areas identified at the
previous review have distinct lifetimes:

- Navigation remembers a route, focus and spotlight selection per visit.
  A visit now links to its predecessor. Opening a title or pressing Back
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

The history change reduced startup JavaScript from 100,930 to 100,898 bytes
on all three builds. Its effect on TV frame times is unmeasured. Keep the
10,000-line checkpoint for a fresh review with device evidence.
