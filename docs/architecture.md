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

At the 10,000-line review, revisit viewer cache invalidation, the size of
the browser's navigation state and the API's progress writer. Check whether
each has acquired a second owner or a policy that can be tested independently.
