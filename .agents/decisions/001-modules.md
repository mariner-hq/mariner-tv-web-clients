# 001: Module ownership and testing

Two TV engines can share decisions about what should happen. Device APIs
and rendering determine how it happens. Keeping those separate lets us
exercise decisions without a television. The cost is an explicit dependency
graph and a second type check with host globals removed.

## Rule

- Add modules when there is behaviour to own. A domain exposes a thin
  `index.ts` of re-exports. Keep implementation details private and preserve
  the public path when splitting responsibilities. A second responsibility
  is sufficient reason to split even a small file.
- Keep each handwritten source or test under `packages/`, `apps/` and
  `scripts/` at 200 physical lines or fewer, including comments and blank
  lines. Split by responsibility even when that adds imports.
- Keep static runtime dependencies acyclic, including within a domain.
  Import shared definitions directly to avoid initialization order
  dependencies through the public index. Type-only references may cycle.
- Keep shared decisions independent of the DOM, vendor SDKs and Node.
  Register a new module and its downward dependencies in the edge table.
  Add platform access with its first real consumer and a guard for the
  permitted direction. No speculative SDK wrappers.
- Each screen may import its own `./en.json` as typed English fallback
  data. Keeping these strings beside the consumer preserves deferred
  loading. The shell import check rejects cross-screen JSON imports and
  the locale test compares the combined labels with each language pack.
- Each implementation has a sibling `.test.ts` that exercises the public
  interface. Put named test functions and factories in `packages/testing/`,
  grouped by domain. Return fresh values; tests specify only what matters.
  A test may use literal inputs and independent expected results.

## Enforcement

- `scripts/architecture.mjs` checks registered sources, import and re-export
  direction, public entry points, test isolation, named test functions,
  sibling tests and exact duplicate function bodies of 60+ tokens ignoring
  whitespace and comments. `scripts/architecture.test.mjs` tests rejection.
- `scripts/check.mjs` supplies TypeScript, JavaScript (including TSX and
  MJS) and CSS to the physical line check. Generated data and build output
  are outside this source set. `scripts/architecture-cycles.mjs` follows
  relative static ES imports and re-exports with explicit file extensions,
  including side-effect imports and mixed value/type declarations.
- `scripts/check.mjs` stops at 10,000 production TypeScript lines. Before
  revising this checkpoint, record which features account for the growth,
  duplicated decisions and removal opportunities, and the measured impact
  on bundle size and device performance. Keep the tests intact.
- `eslint.config.mjs` additionally limits functions to 50 code lines,
  nesting to 3 and cyclomatic complexity to 10, including the guard scripts.
  Typed lint rejects unsafe escapes and floating promises in TypeScript.
- `pnpm typecheck` compiles production without host types, then includes
  tests. `pnpm test` requires 95% lines/functions and 90% branches across
  loaded production code. Node coverage alone cannot detect unloaded files.
- Review responsibility: verify meaningful assertions, public reachability,
  cohesive ownership and duplicated decisions expressed in different code.
  Extract shared behaviour only when the callers share the same rule.
