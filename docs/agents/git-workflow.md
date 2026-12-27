# Git workflow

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
- Merge your own PR only when the maintainer asks; otherwise leave it open once it is ready. When asked, use
  `gh pr merge --squash` after the required checks pass.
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
