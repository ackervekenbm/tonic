# Build and release

For dependencies, CI and the Docker image.

## CI

- `.github/workflows/ci.yml` runs on every PR and on `main`: `check` (typecheck, lint, test, build, e2e) and `api-postgres`
  (the API suite against a real Postgres).
- `.github/workflows/docker.yml` runs on every PR: `smoke` (build the image, boot it, probe `/healthz`, non-root, SPA,
  `sw.js` precaching `index.html` and the entry script) and an `arm64` build.
- After `ci` passes on `main` it pushes `ghcr.io/ackervekenbm/tonic:latest` and `:sha-<sha7>`. The image is **private**.
- Actions are pinned by commit SHA (version in a comment) and the Docker base image by digest; Dependabot bumps both.
  CodeQL (default setup) scans every PR.

## Dependencies

- Every `updates:` entry in `.github/dependabot.yml` assigns its PRs to `ackervekenbm`. Keep it on any entry you add.
- The `typescript` major and Node majors in the Docker image are ignored, and `node-web-audio-api` is held below 2.3 (it
  needs `libpipewire`, which CI runners lack). Everything else, majors included, arrives in the weekly groups.
- `overrides` in `pnpm-workspace.yaml` patch dev-only alerts the parents don't take yet: `workbox-build>glob` ^14 (never
  minimatch 11 under its glob 11, which in Jukebox made `sw.js` precache nothing), `cross-spawn`, eslint's `minimatch@11`,
  drizzle-kit's old `esbuild` (#214). Drop each once its parent ships the fix.
- pnpm 10 runs no dependency install scripts, and none are allowed (`onlyBuiltDependencies` is unset). A dependency that
  needs one must be allowed explicitly in `pnpm-workspace.yaml`.
