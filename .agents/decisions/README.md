# Architecture decisions

Read the [founding premise](founding-premise.md) for every change.

| Area | Decision | Enforcement |
| --- | --- | --- |
| Shared code and tests | [001: Module ownership and testing](001-modules.md) | `pnpm verify` and review |
| Browser and TV builds | [002: Shared TV shell](002-shell.md) | build, guards and browser tests |
| Presentation and device behaviour | [TV review checklist](../../docs/tv-ux.md) | Manual device review |

Add a decision when changing a constraint that future work depends on.
State the trade-off, rule and enforcement. Link the executable check or
explicitly identify the review responsibility.
