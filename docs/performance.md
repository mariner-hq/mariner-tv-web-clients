# Home browsing budgets

Run `pnpm build` then `node --test scripts/browser/budget.test.mjs` with
Chrome installed. Playwright opens the packaged browser build at 1280×720.
The fixture serves 13 rows of four distinct poster paths with the same
synthetic 1200×1800 JPEG. All media requests stay local to Playwright.

- Hold downloads during a rapid trip down and back. At most two fetches
  may overlap; both endpoints must get service. Sign-out cancels pending work.
- Decode all 52 posters. At most 48 object URLs may remain. Retracing four
  rows must reuse their URLs without another request. Sign-out must revoke
  every URL and terminate the single worker. These checks track browser API
  calls; they cannot establish heap size or garbage collection.

For diagnostics run `node scripts/browser/budget-frames.mjs` alone. After
one warmup it reports five round trips, allowing two animation callbacks
after each key and waiting for endpoint posters. Compare interval distributions
on the same idle host and Chrome version. Callback gaps include test overhead.
They have no pass threshold. Verify displayed frames separately on each TV.
