# Deploying Tonic

`docs/deploy/compose.yml` is the OMV stack `tonic` (paste unchanged; OMV fills in `CHANGE_TO_COMPOSE_DATA_PATH`).
Passwords must be URL-safe (`openssl rand -hex 24`). Secrets (`POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET`) go only in the stack's Environment box; see `.env.example`.

- Image: `ghcr.io/ackervekenbm/tonic:latest` (linux/arm64), published by `.github/workflows/docker.yml` on merge to `main`. The image is private; the NAS needs `docker login ghcr.io` with a `read:packages` token.
- No host port is published: Caddy reaches `tonic:8080` over the `proxy` network. The login rate limiter trusts `X-Forwarded-For`, which only Caddy may set, so there is deliberately no plain-HTTP fallback.
- `BASE_URL` must be the exact public `https://` origin Caddy serves (the server refuses `http://` except for `localhost`). Passkeys use its host as their relying-party ID, so changing the domain invalidates every passkey; users then sign in with their password and add a new one on Profile.
- Offline use needs HTTPS too: browsers only run the service worker on `https://` origins (and `localhost`). Caddy must not cache or rewrite `sw.js` (the app sends it `no-cache`, so a deploy reaches open apps on their next load).
- Create a user: `docker exec tonic node apps/api/dist/cli.js create-user --email <e> --name <n>`. It prints a link to `BASE_URL/set-password`; send it to the person, who picks their own password there (12+ characters). The link works once, for 7 days; run the command's reset below for a new one.
- Forgotten password: `docker exec tonic node apps/api/dist/cli.js reset-password --email <e>`. The old password stops working at once, every device is signed out, the account's passkeys are removed, and it prints a new link. Learners change their password themselves on Profile → Account.
- Backups: the `backup` service (container `tonic-backup`) writes `tonic-YYYYMMDD.dump` at 03:30 in `TZ` (default Europe/Brussels) and keeps 14; a failed dump never replaces or prunes good ones. When the newest dump is over 26 hours old, the container shows as unhealthy; the reason is in its log. Restore: stop the `tonic` service first (OMV Compose → Services → tonic → Stop), then `docker exec tonic-backup pg_restore -e -C -c --if-exists -d postgres /backups/<file>`, then start it. That drops and recreates the whole database, so a dump from before a migration restores too; if it says the database is being accessed by other users, `tonic` is still running and nothing was changed.
- Database migrations (new tables such as `songs`) run when the `tonic` container starts; there is nothing to run by hand and no new environment variable. The backups cover them.
- Homelab wiring (Caddy block, README rows): see the `tonic/` folder in the homelab repo.
