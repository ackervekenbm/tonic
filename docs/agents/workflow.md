# Workflow

How a change gets from an idea to `main`.

## Issue first (mandatory)

- Create a GitHub issue before starting any new work item: `gh issue create --title "<what>" --body "..."`.
- One issue, one branch, one PR, branched off the latest `main`. Don't stack PRs by default.
- Name the branch `fix/...`, `feat/...` or `chore/...`.
- Put `Fixes #<n>` on its own line in the PR body, so the issue closes on merge.

## Pull requests

- `main` is protected (ruleset `main-branch-protection`): **no direct pushes**, linear history, and every change lands
  through a PR and a **squash merge** (the only merge method).
- Required checks: `check`, `api-postgres` and `smoke`, on a branch that is up to date with `main` (the PR's **Update
  branch** button, or merging `main` in).
- **Never merge your own PR.** Ready PRs are handed over to the owner, who merges or asks for the merge.
- Every PR body follows `.github/pull_request_template.md`, also with `gh pr create --body`: tick what is done, tick and
  ~~strike through~~ what does not apply, and drop "After merge" when there is nothing to do.
- Commit messages are imperative, a single paragraph (plus context lines), and reference the fix: `Fixes #<n>`.
- GitHub deletes the head branch after merging; delete the local one too
  (`git checkout main && git fetch --prune && git branch -D <branch>`).

## Copyright headers

Tonic is public but **all rights reserved**: there is no `LICENSE` file and every `package.json` says
`"license": "UNLICENSED"`. Never add a licence, open-source or otherwise, without the owner.

Every tracked `.ts`, `.tsx`, `.js`, `.mjs` and `.css` file starts with this (a `/* … */` block in CSS, after a shebang in
scripts):

```ts
// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.
```

`pnpm lint` runs `scripts/check-headers.mjs`, which fails on a tracked file without it; `node scripts/check-headers.mjs
--fix` adds it (files are checked once `git add`ed).

## Docs

- **README upkeep is mandatory.** `README.md` is the project's front page, so it has to match the app. Update it in the
  **same PR** when you add, remove or rename a feature, a control or a setting; change a command, port, environment
  variable or image tag; or change what is stored where.
- Keep the README's style: title, tagline and badges, short emoji highlights, detail in `<details>` sections, plain
  user-facing wording. If nothing in it is affected, strike it through in the PR checklist.
- The same rule holds for `docs/agents/` (architecture) and `docs/deploy/README.md` (deployment). A new fact goes in its
  topic file; `AGENTS.md` keeps only what every task needs and stays under 50 lines.
- Plans, specs, design mockups and screenshots are working documents: write them locally (`docs/superpowers/` is
  git-ignored) or in the issue or PR, never commit them. What outlives the work goes into the README, `docs/agents/` or
  `docs/deploy/README.md`.
- The homelab wiring (Caddy route, README rows) lives in the private homelab repo; never copy its network details here.

## Dependencies

- Every `updates:` entry in `.github/dependabot.yml` assigns its PRs to `ackervekenbm`. Keep it on any entry you add.
- The `typescript` major and Node majors in the Docker image are ignored, and `node-web-audio-api` is held below 2.3 (it
  needs `libpipewire`, which CI runners lack). Everything else, majors included, arrives in the weekly groups.
- `overrides` in `pnpm-workspace.yaml` patch dev-only alerts the parents don't take yet: `workbox-build>glob` ^14 (never
  minimatch 11 under its glob 11, which in Jukebox made `sw.js` precache nothing), `cross-spawn`, eslint's `minimatch@11`.
  Drop each once its parent ships the fix.
- pnpm 10 runs no dependency install scripts, and none are allowed (`onlyBuiltDependencies` is unset). A dependency that
  needs one must be allowed explicitly in `pnpm-workspace.yaml`.
