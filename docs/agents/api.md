# API and shared schemas

`packages/shared` holds the zod schemas shared by API and web (`AttemptRecord`, the attempts batch). `apps/api` is a Hono
server with Drizzle on Postgres or PGlite; it also serves the built web app.

## Server

- Entry `src/server.ts`; env checked by `serverEnvError` (`BASE_URL` must be https unless its host is
  `localhost`/`127.0.0.1`).
- `DATABASE_URL=postgres://…` or `pglite://<dir>`. PGlite is for one process at a time: `<dir>.lock` holds its pid and
  `createDb` refuses a folder in use.
- Local runs: `pnpm start`, `pnpm user:add` and `pnpm user:password` in `scripts/local.mjs`, with PGlite in `.data/db` and
  the auth secret made once in `.data/secret`.
- `static.ts` serves the web app: `index.html` no-cache, assets immutable; everything else, `sw.js` included, no-cache.

## Accounts

Better Auth, email and password, **sign-up disabled**.

- Users come from `src/cli.ts create-user`. `create-user` and `reset-password` never take a password: they set a random
  one nobody knows (`unknownPassword`) and print a one-time `BASE_URL/set-password?token=…` link.
- The link's token is `passwordToken` in `auth.ts`: Better Auth's own `reset-password:<token>` verification row, 7 days,
  only a user's newest one works. `routes/setpassword.tsx` posts it to Better Auth's `/reset-password`; that page is
  outside the shell, like `/login`.
- `reset-password` also signs out every device and removes the passkeys.
- `TONIC_PASSWORD` sets a known password instead, for tests and scripts.
- `request-password-reset` stays off: there is no mail.
- Bodies on `/api/auth/*` are ≤ 64 KB, as anyone can post there.

## Passkeys

- The plugin stores WebAuthn credentials in the `passkey` table, rpID = the `BASE_URL` host. Only a signed-in user can add
  one.
- Passkeys check the `BASE_URL` origin, so to try them in dev use the built server (`pnpm build` + the API) or set
  `BASE_URL` to the Vite origin.

## Sync routes

- The web app names the user its data belongs to in `x-tonic-user`; another user's session gets a 401, so a tab left open
  refreshes its session instead of syncing. Requests without the header are taken as the session's user.
- Attempts: `routes/attempts.ts`.
- Songs: `routes/songs.ts`, table `songs`, per user and fingerprint only `title`, `verified_key` and `updated_at`.
  - `GET /api/songs`.
  - `PUT /api/songs/:fingerprint`: a strict `SongPut` body ≤ 1 KB. It keeps the newer `updatedAt` and returns the stored
    row; a stamp over 5 min ahead is pulled back to now.
  - `DELETE /api/songs/:fingerprint`.
