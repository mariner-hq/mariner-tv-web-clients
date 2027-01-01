# TV API compatibility

Run `node scripts/contracts.mjs` with the server OpenAPI file at
`../mariner-server/openapi/spec.json`, or point `MARINER_SPEC` at a saved
OpenAPI JSON file. `bash scripts/verify.sh` runs this check when the default
file exists or `MARINER_SPEC` is set. Use an explicit file in CI so a
missing checkout cannot silently skip validation.

```sh
MARINER_SPEC=/path/to/current.json node scripts/contracts.mjs
MARINER_CONTRACT=baseline MARINER_SPEC=/path/to/older.json node scripts/contracts.mjs
```

Both modes check all five grant operations if any grant route is present.
The sessions response may be an array or an offset page with `has_more`.
Both modes check ranked related series when the server declares the route.
The TV uses genre matches when an older server returns 404.
Both modes check the season list and the playback snapshot batch. The solo
player uses the latter only after discovering playback sync version 1.
The request contains distinct IDs for one page. A response must match
the requested order, account and version. A null snapshot leaves history
unknown; a null state within a snapshot means no recorded progress.
The default (`full`) also requires previous-episode navigation, account-wide
sign-out with `X-Mariner-Expected-User`, and the `watched` sync intent.
The older `baseline` permits those additions to be absent. A missing
previous episode hides the action. Older servers can reject explicit
watched or account-wide sign-out requests; the TV keeps its current state
and does not substitute a progress write or a local sign-out.

The following groups are independently optional in `baseline`:

- **Device pairing:** both device start and poll paths may be absent.
  Either path triggers checks for both POST operations, the challenge,
  polling body, pending (202), slow-down (429) and approved (200) responses.
- **HLS audio selection:** both `hls_audio_selection` on technical info and
  `audio_track_index` on HLS start may be absent. Either signal requires
  both declarations and a required integer `track_index` on audio tracks.
  A nullable capability flag is valid; the TV only enables selection on true.
  The current contract also checks preferred track and accessibility metadata.
  When grants are present, selected-track remux uses `audio_index`.

For viewer-facing fallbacks, see [TV compatibility](https://github.com/mariner-hq/mariner-docs/blob/main/docs/reference/tv-compatibility.md).
When adding an optional feature, exercise both the advertised capability
and its absence in the packaged client. Document the behavior in the
viewer guide and record the change under Unreleased.

## What the check compares

The operation list comes from `apps/tv/api/operations.ts`. The request and
response shapes in `scripts/contracts/` describe the TV adapters. Update
them alongside changes to request builders, decoders or status handling.
Every endpoint needs a response expectation, including an explicit `null`
when the client does not decode a structured body.

- Requests check path and query parameters, JSON bodies, nested fields,
  array elements and sent variants. An input may become required if the TV
  always supplies it. A newly required input the TV may omit fails.
- Responses check declared numeric success statuses, content types for
  JSON, SSE, JPEG and WebVTT, plus selected statuses that change TV
  behaviour (for example 204 for next-up and 409 for sync). Required
  decoder fields must be guaranteed. Optional fields the TV uses must
  remain documented, even when individual responses can omit them.
  Additional response fields and optional server inputs are allowed.
- Local references, nullable types, tagged `oneOf` branches and enum
  values are checked structurally. New server control actions are fine;
  unknown library entry variants fail the TV decoder. Sync outcomes are
  pinned for review because they govern retries and progress writes.

## Limits

This checks a subset of OpenAPI 3.1 used by the TV. It does not derive
expectations automatically from TypeScript or exercise a running server.
The schema cannot establish handler behaviour, authentication, URL safety,
numeric bounds, formats, timing, media bytes or SSE payloads. Dynamic
artwork URLs outside the endpoint registry are excluded. Plain strings
cannot prove supported values. Untyped JSON such as filters, rules,
preference values, activity data and trickplay frames only has field-level
coverage. Unsupported schema compositions may need manual review.

`pnpm guards` runs synthetic compatibility regressions without a server.
Run the full and baseline comparisons separately with the intended saved
specs, then use browser and device journeys for runtime evidence.
