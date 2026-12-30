# Contributing to Mariner for Samsung and LG TVs

Start with the [code of conduct](CODE_OF_CONDUCT.md). Search existing
issues and pull requests before starting work. Discuss larger changes
in an issue first. Report [security concerns privately](SECURITY.md).

## Make a change

1. Follow the [build instructions](README.md#build-from-source). Work on
   a branch based on `main` and keep each pull request focused.
2. Read the [architecture](docs/architecture.md) and [decisions](.agents/decisions/README.md).
   Preserve existing sessions and compatibility with older servers.
3. Add a regression test for the viewer action. Test shared logic through
   its public index. Use synthetic accounts in browser tests.
4. Run `pnpm verify`. See [testing](docs/testing.md) for API checks and
   [TV review](docs/tv-ux.md) for remote navigation and device testing.
5. Update the [contributor guides](docs/README.md) for engineering changes.
   Record viewer-facing changes under Unreleased and update the
   [TV guide](https://github.com/mariner-hq/mariner-docs/blob/main/docs/guide/smart-tv.md).
   Sign your commits and open a pull
   request explaining the change, how you tested it and what remains untested.

Remove private media, addresses, tokens and signing material from examples,
logs and screenshots. Never upload a certificate profile.

## Licensing

You retain copyright to your contributions. By submitting a pull request,
you agree to license your contributions under the same [MIT](LICENSE-MIT)
or [Apache 2.0](LICENSE-APACHE) terms as Mariner.
