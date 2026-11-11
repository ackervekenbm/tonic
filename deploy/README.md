# Deploying Tonic

`deploy/compose.yml` is the OMV stack `tonic` (paste unchanged; OMV fills in `CHANGE_TO_COMPOSE_DATA_PATH`).
Secrets (`POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET`) go only in the stack's Environment box; see `.env.example`.

- Image: `ghcr.io/ackervekenbm/tonic:latest` (linux/arm64), published by `.github/workflows/docker.yml` on merge to `main`. The image is private; the NAS needs `docker login ghcr.io` with a `read:packages` token.
- No host port is published: Caddy reaches `tonic:8080` over the `proxy` network. The login rate limiter trusts `X-Forwarded-For`, which only Caddy may set, so there is deliberately no plain-HTTP fallback.
- Create a user: `docker exec tonic node apps/api/dist/cli.js create-user --email <e> --name <n>`
- Backups: the `backup` service writes `tonic-YYYYMMDD.dump` at 03:30 and keeps 14. Restore: `pg_restore -c -d tonic /backups/<file>` (from a postgres container with PG* env set).
- Homelab wiring (Caddy block, README rows): see the `tonic/` folder in the homelab repo.
