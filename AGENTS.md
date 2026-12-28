# tonic

An ear-training app: learn to hear the tonic ("home") and every scale degree relative to it, in any key. Lessons teach
with playable examples, then practice rounds, then a test. It runs on the home server for a few invited users, behind
Caddy with HTTPS. A pnpm monorepo (Node 22, TypeScript, ESM).

## Commands

```bash
pnpm install --frozen-lockfile
pnpm typecheck && pnpm lint && pnpm test    # unit tests (vitest projects)
pnpm build && pnpm e2e                      # e2e needs: pnpm exec playwright install chromium
```

**Every change runs all of the above.**

## Always

- **Issue first, then a branch and a PR.** See [git workflow](docs/agents/git-workflow.md) before the first commit.
- Never push to `main`, and merge your own PR only when the maintainer asks.
- **All rights reserved.** Never add a licence without the owner. New `.ts`, `.tsx`, `.js`, `.mjs` and `.css` files need
  the copyright header: `git add` them, then `node scripts/check-headers.mjs --fix`.
- **Teach before testing.** A learner meets a lesson's theory pages before its exercises, and is never dropped into an
  exercise type nobody explained. New exercise types come with an intro and a guided first practice round (unscored).
- Every control in the exercise player must make sense to a first-time user (Replay plays the whole question; Play tonic
  plays home).
- Progress is described per lesson (practising, passed, mastered), never as XP or streak pressure.
- **Docs change in the same PR:** `README.md` when users would notice, the topic file below when its facts change.
- Plans, specs, mockups and screenshots stay out of the repo, and so do the homelab's network details.

## Read before you work on

| Topic | Covers |
|-------|--------|
| [Engine](docs/agents/engine.md) | `packages/engine`: theory, chords, mastery, rhythm, band loops, audio, key analyser |
| [Exercises](docs/agents/exercises.md) | Every exercise kind: generator, answers, feedback, skills; how to add a kind |
| [Content](docs/agents/content.md) | `packages/content`: courses, lessons, example and figure formats |
| [API](docs/agents/api.md) | `apps/api`: accounts, passkeys, sync routes; `packages/shared`: the schemas |
| [Web app](docs/agents/web.md) | `apps/web`: progress, tests, Today, Learn, player, keyboard, settings, offline |
| [Song lab](docs/agents/song-lab.md) | Songs on the device, analysis, Find the key, Find notes, song sync |
| [Testing](docs/agents/testing.md) | Unit and e2e tests |
| [Git workflow](docs/agents/git-workflow.md) | Issues, PRs, commits, copyright headers |
| [Documentation](docs/agents/documentation.md) | README and docs upkeep, plans and mockups |
| [Build and release](docs/agents/build-and-release.md) | CI, the Docker image, dependencies |
| [Deployment](docs/deploy/README.md) | The server stack, secrets, backups and restore |
