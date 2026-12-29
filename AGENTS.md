# Mariner TV web clients

Read [the premise](.agents/decisions/founding-premise.md) first, then the
[decision index](.agents/decisions/README.md). Work in this checkout for
Samsung Tizen and LG webOS.

1. Identify the viewer action and failure case. Check existing owners in
   `packages/` before adding code. Keep one reason to change per module.
2. For server behaviour, verify the wire contract in
   `../mariner-server/openapi/spec.json` and the relevant handler. Stop and
   flag missing facts. Never invent capabilities, credentials or endpoints.
3. For UX, follow the [Mariner design system](https://github.com/mariner-hq/mariner/blob/main/designs/design-system.md)
   and the [TV review checklist](docs/tv-ux.md).
4. Test observable behaviour through the public index. Use fresh defaults
   and narrow overrides from `packages/testing/<domain>.ts`. A recurring
   defect needs a regression test at the owner; a recurring structural
   violation needs a failing example in `scripts/architecture.test.mjs`.
5. Run `bash scripts/verify.sh` after changes. Fix violations at their
   source. Do not silence checks, widen budgets or add exception lists to
   land a change. Record decisions and update the matching check together.
   Run browser journeys with Playwright against the packaged browser build.
6. Report device evidence separately from Node and browser results.
   Update `../mariner-docs` when user-visible behaviour ships.
