# Documentation

For any change a user or contributor would notice, and for plans and mockups.

- **README upkeep is mandatory.** `README.md` is the project's front page, so it has to match the app. Update it in the
  **same PR** when you add, remove or rename a feature, a control or a setting; change a command, port, environment
  variable or image tag; or change what is stored where.
- Keep the README's style: title, tagline and badges, short emoji highlights, detail in `<details>` sections, plain
  user-facing wording. If nothing in it is affected, strike it through in the PR checklist.
- The same rule holds for `docs/agents/` (architecture) and `docs/deploy/README.md` (deployment). A new fact goes in its
  topic file; `AGENTS.md` keeps only what every task needs. Aim for about 50 lines there, but don't cut or squeeze useful
  rules to hit the number.
- Plans, specs, design mockups and screenshots are working documents: write them locally (`docs/superpowers/` is
  git-ignored) or in the issue or PR, never commit them. What outlives the work goes into the README, `docs/agents/` or
  `docs/deploy/README.md`.
- The homelab wiring (Caddy route, README rows) lives in the private homelab repo; never copy its network details here.
