# TV review checklist

Check each interaction from the sofa with a remote.

- Can the viewer identify the focused action immediately, including over
  bright artwork? Check contrast, overscan and long translated titles.
- Can a viewer reach and leave every action with directions, Select and
  Back? Dismiss the topmost overlay first. Restore by stable row and item
  identity, scoped to the current account and screen.
- Repeat with delayed artwork, a failed refresh, empty rows and a changed
  account. Preserve useful content and keep retry reachable. Never display
  another viewer's cached state.
- Keep a title in Continue Watching even when it also appears in the
  spotlight. Use Port Light when
  artwork is missing. Show Resume only with known progress.
- Record model, OS, server version, input device, journey and result.
  Include cold launch and suspend/resume. Label browser and emulator
  observations separately from physical device evidence.

## Home responsiveness

Use the same account, feed and artwork on both builds. With a clear screen
and no one else using the TV, start at the spotlight. Move across Continue
Watching, then down through at least six rows, reverse direction and repeat.
Test both single presses and a held direction. Record missed inputs, focus
changes, long frames, artwork requests and time until the selected cover is
visible. Repeat with the network throttled. Inspect aggregate timings only:
keep tokens, server URLs, titles and viewing history out of the report.

Key handler duration and the time across two animation frames measure
different parts of this path. Neither measures the panel's presentation time.
Verify that larger artwork is processed in the worker where available,
that Back cancels obsolete loads, and that switching viewers releases the
old cache. Check a device with no worker support separately.

## Watch Together

Use two test viewers and two displays. Leave the second viewer in the
directory while the first creates a room. Verify discovery, Ready, Start,
pause from either device, seeking, chat, individual subtitles, connection
loss and rejoining. Leave one screen playing while the other exits.
Check the server for leaked seats and unintended solo history writes.
