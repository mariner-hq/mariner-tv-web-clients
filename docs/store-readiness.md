# Mariner TV store preparation

**Draft for development preview 0.2.1.** Neither store submission is ready.
The [preview workflow](../.github/workflows/publish.yml) produces downloads
for GitHub prereleases. Store accounts, submission rules, review access and
approval remain unverified. The dimensions below describe local files.

## English listing drafts

### LG webOS TV

**Name:** Mariner

**Short description:** Browse your Mariner library on LG TV and pick up a movie where you left off.

**Description:**

Bring the movies and shows on your Mariner server to your LG TV. Start on
Home to see what’s next in a series, or use your remote to search for a
favorite film. Follow a cast credit to find another movie in your library.

Save a title to Favorites for later. When you’re ready to watch, resume
from a saved position or start over. If the movie includes text subtitles,
you can adjust their size and timing as you watch.

You’ll need a compatible Mariner server that your TV can reach, its address
and an account on that server. Mariner includes no movies or shows.

### Samsung Tizen TV

**Name:** Mariner

**Short description:** Find and play movies and shows from your own Mariner server on Samsung TV.

**Description:**

Looking for something you haven’t seen? Use your Samsung TV remote to
filter your library by watch status, browse by genre or search by title.
Group your picks into collections for movie night.

Open a series to find your next episode, or return to a film in Continue
Watching. Use the timeline to revisit a scene or jump to a chapter when
chapter information is available.

You’ll need a compatible Mariner server that your TV can reach, its address
and an account on that server. Mariner includes no movies or shows.

## Prepare review access privately

Before handing off either build, assign someone to maintain an isolated
review server for the review window. Provide the final HTTPS origin, a
disposable non-admin username and password, the exact searchable movie
title and a support contact through an approved private channel. Keep
these details out of the listing, repository, screenshots and logs.
Revoke access after review.

Use rights-cleared content with artwork, sound and enough running time to
seek. Give each review account access to the movie and start with no saved
progress. Rehearse the steps below from a fresh install on each TV. Confirm
the TV trusts the certificate, the deployment permits the packaged app’s
actual origin and preflight requests, and artwork and HLS playback work
without redirects. The browser development proxy is absent from both
packages. See [server access](platforms.md#connecting-to-a-server).

### Local rehearsal movie

Generate **Beacon Passage**, a three-minute animated sailing scene, with
Node 24, Chrome, FFmpeg (including libx264) and ffprobe. Use a new directory
outside the checkout. The command refuses to overwrite an existing folder.

```sh
node scripts/review-movie.mjs "$HOME/Beacon Passage"
```

The generator draws the frames locally and synthesizes stereo surf from
filtered noise. It checks the resulting 720p24 H.264 movie, AAC channels
and embedded English text track. The folder also contains a poster,
backdrop and the caption source. Import just the MP4 into the isolated
review library. Assign the JPEGs separately and verify the title and
artwork before taking screenshots. Keep the SRT outside the library to
avoid duplicate subtitles.

For a reproducible check, enable English subtitles and seek to 1:21.
The sailboat should cross the sun’s reflection while the matching caption
is visible. Pause and return to details to check the resume point.
Generation does not provision a server or give anyone access.

After `pnpm build`, run a local walkthrough in Chrome using the generated
movie and a new screenshot directory:

```sh
node scripts/review-journey.mjs "$HOME/Beacon Passage" "$HOME/TV review drafts"
```

For a translated interface, append `ar`, `de`, `es`, `fr` or `pt` and use
a new destination for each run. English (`en`) is the default. The sample
movie, its library metadata and the English caption stay the same so
right-to-left interfaces also exercise mixed text directions.

The walkthrough uses synthetic server responses, converts the movie to
HLS and WebVTT, and checks playback, the active caption, the final progress
write and reader release. It saves four 1920×1080 draft PNGs per platform:
Home, Search, details and paused playback. Inspect them for layout and
caption visibility. They show desktop Chrome running the packaged web
builds. Repeat on the target TVs before selecting store images.

## Reviewer walkthrough for either TV

Use the directional pad, Select (OK/Enter) and Back. These labels assume
English. The review account and movie title are supplied separately.

1. Launch **Mariner**. In **Server address**, enter the supplied HTTPS
   address including any port, without a path. Skip **Connect a device**.
2. Enter **Username** and **Password**. Clear **Stay signed in on this TV**
   (on by default) and choose **Sign in**. Home should show library artwork.
3. In the top navigation choose **Search**. Enter the supplied movie title
   in **Search by title**, then choose **Search** beside the field.
   Select the matching card to open its details.
4. Choose **Play** (or **Resume** on a repeat visit). Check for moving
   video and sound. If the controls disappear, press Down to reveal them.
   Select **Pause**, check that playback stops advancing, then select **Play**.
5. From the playback buttons press Up to focus the timeline. Press Right
   to preview a later time, then Select to jump. Check that playback
   continues from the new position.
6. Press Back to close any open controls panel, then Back as needed to
   stop playback and return to the movie. Press Back again and check that
   focus returns to the movie in the search results.
7. In the top bar select the viewer’s name, then **Sign out**. Check that
   the sign-in form returns without a warning. With the keyboard closed,
   press Back and choose **Exit** at **Exit Mariner?**.

If sign-in fails, check the supplied address and credentials with the
review contact. If playback stalls and **Try again** appears, select it.
Report any persistent failure with the TV model, OS, app version, step
and error message. Omit private account and server details.

## Local inventory

Both manifests name the app **Mariner**, version `0.2.1`, with `index.html`
as the entry point. The [packaging script](../scripts/release.sh) defines
the following preview outputs.

| Platform | Manifest and launcher icon | Preview output |
| --- | --- | --- |
| [LG webOS](../platforms/webos/appinfo.json) | ID `blue.mariner.tv`, vendor `Mariner`, resolution 1920×1080, empty `requiredACG`, app handles Back. [PNG](../platforms/webos/icon.png) 80×80 RGBA. | `blue.mariner.tv_0.2.1_all.ipk` for Developer Mode testing. |
| [Samsung Tizen](../platforms/tizen/config.xml) | Widget `https://mariner.blue/tv`, application `MarinerTv1.Mariner`, package `MarinerTv1`, profile `tv-samsung`, required version `4.0`. [PNG](../platforms/tizen/icon.png) 117×117 RGBA. | `mariner-tizen-0.2.1-emulator.wgt` uses the emulator certificate. `mariner-tizen-0.2.1-unsigned.zip` is a project for local signing. |

- [Home image](../.github/assets/home.jpg): 1920×1080 JPEG used in the
  README. Check that it represents the candidate build and that all visible
  artwork is cleared for promotion before reuse.
- [Port Light](../.github/assets/logo.svg) and [light-background variant](../.github/assets/logo-light.svg):
  SVG brand sources. The build copies the first as `logo.svg`.
- Still to prepare: approved store artwork and screenshots for each
  platform. Capture Home, search results, movie details and playback
  controls using the cleared library. Check for private details, crop,
  legibility and current UI labels before export.

## Decisions before submission

Use the [TV data guide](privacy.md) to check disclosures against the
candidate build. The publisher still needs to confirm the public policy
URL, contact details and any retention terms for services it operates.

- **LG:** Confirm seller ownership of the app ID, update path, accepted
  IPK and manifest settings. Test directional input, Magic Remote pointer,
  Back and exit on the proposed models. The [recorded LG run](platforms.md#physical-tv-results)
  used a separate test identity and inspector input on one TV.
- **Samsung:** Confirm seller ownership of the widget, application and
  package IDs, production signing process and custody of the author
  certificate for updates. Review wildcard origin access for viewer-entered
  servers and the internet and TV input device privileges. Test a signed
  candidate on physical hardware, including remote media keys and Back.
  Samsung hardware evidence is pending.
- **Both stores:** Decide territories, languages, category, age rating,
  pricing and publisher identity. Confirm agreements, media rights,
  support and privacy URLs, and disclosures for account data, viewing
  history and chat. Remembered sessions store the server origin, viewer
  ID and token locally; the app does not save the password. Confirm each
  store’s current text limits, image specifications and review materials.
- **Compatibility:** Choose model and server versions only after testing
  cold launch, upgrade, sign-in, long-form playback, recovery and
  suspend/resume on the candidate. Follow the [TV checklist](tv-ux.md)
  and record hardware results separately from browser and emulator runs.
  A development target year alone cannot establish compatibility.
