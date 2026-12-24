# Testing

Unit tests are vitest projects in each package's `test/` folder; `e2e/` is Playwright against the built server.

## CI

- `.github/workflows/ci.yml` runs on every PR and push: `check` (typecheck, lint, test, build, e2e) and `api-postgres`
  (the API suite against a real Postgres).
- `.github/workflows/docker.yml` runs on every PR: `smoke` (build the image, boot it, probe `/healthz`, non-root, SPA,
  `sw.js` precaching `index.html` and the entry script) and an `arm64` build.
- After `ci` passes on `main` it pushes `ghcr.io/ackervekenbm/tonic:latest` and `:sha-<sha7>`. The image is **private**.

## End-to-end specs

- `practice.spec.ts`: the whole flow. The first lesson's pages, a guided practice round of 10, its test of 20, "Passed"
  and the next lesson, then sync and re-login.
- `degree.spec.ts`: a Finding home degree question (cadence, pad preview, keys outside the choices ignored, Enter
  checks). `sound.ts` records the piano notes the page starts.
- `password.spec.ts`: an invite link sets a password once, then Change password. Global setup creates its user without
  `TONIC_PASSWORD` and hands the printed link on in `E2E_INVITE_LINK`. It has its own `X-Forwarded-For`, so its sign-ins
  don't use up the next spec's rate limit.
- `offline.spec.ts`: offline practice through the service worker.
- `dictation-layout.spec.ts` (its own user): dictation feedback with a missed and an extra note fits 390×664 and 320×568
  with nothing scrolled. The page's `crypto.getRandomValues` for one Uint32 cycles through seeds whose dict-12-16 phrase
  has 16 notes and lines up, so every run is the worst case, 17 results. It reads the phrase from the piano samples the
  page starts.

## Content and render tests to know about

- Content tests hold every skill to templates that can meet its mastery rule, every chord, quality and progression an
  exercise asks to its lesson's pages, and every lesson whose dictation crosses home to an example that does.
- The engine's render tests hold loudness: see [Engine](engine.md).
- `test/analyser.accuracy.test.ts` renders 144 synthetic songs and holds MIREX ≥ 0.85 and exact tonic ≥ 90%.
  `pnpm test:analyser:songs <dir>` (`scripts/analyser-songs.ts`) is the local real-song report.
