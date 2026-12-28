# Security policy

## Reporting a vulnerability

Please report security problems privately, not in a public issue:

- Use **Report a vulnerability** on the repository's **Security** tab (GitHub
  private vulnerability reporting).
- If that option isn't available, open an issue that only asks for a private
  contact, without any details of the problem.

You'll get an answer within a week. Fixes land on `main` and ship in the next
`ghcr.io/ackervekenbm/tonic:latest` image; there are no older release lines
to patch.

## Scope and design notes

Tonic runs on a home server for a handful of invited people, behind Caddy with HTTPS.
Keep that in mind when judging impact:

- **Closed registration.** Accounts are created only with the server CLI
  (`create-user`); there is no sign-up route. The CLI never takes a password: it gives the account a random one
  nobody knows and prints a one-time link (Better Auth's reset token, 32 random bytes, 7 days, only the user's newest
  link works) to `/set-password`, where the person picks their own. Asking for a reset by email stays off.
  `reset-password` replaces the password with a random one at once, signs out every device, removes the account's
  passkeys and prints a new link. **Profile → Account → Change password** needs the current password and signs out
  the other devices. Sign-in is rate limited per IP, Change password to 5 tries a minute.
- **Passkeys.** WebAuthn through Better Auth's passkey plugin; the relying-party
  ID is the host of `BASE_URL`. Sign-up stays disabled: a passkey can only be
  added to an existing account by someone already signed in to it (with a
  session from the last day), and the password always remains as a fallback.
- **Not inside another page.** Browsers refuse to show it in a frame on any site, so no page can steer a signed-in
  user's clicks into it.
- **Behind a proxy only.** The rate limiter trusts `X-Forwarded-For`, which only
  Caddy may set, so the container publishes no host port.
- **Secrets** (`BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`) come only from the
  environment, never from the repo, the database or logs.
- **The database** (Postgres) holds accounts, sessions, passkeys (public keys only), practice attempts and, per song, a
  fingerprint of the file (SHA-256), its title and verified key.
  Every attempts and songs route is scoped to the signed-in user.
- **Audio files** (Song lab) are decoded in the browser and never uploaded; only a song's fingerprint,
  title and verified key sync.

Reports about one user reading or writing another user's attempts or songs, about
signing in without an account, or about secrets leaking are very welcome.
