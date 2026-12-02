// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { parseArgs } from 'node:util';
import { createAuth, createUser, LINK_DAYS, passwordToken, resetPassword, unknownPassword } from './auth.js';
import { createDb } from './db/client.js';
import { migrate } from './db/migrate.js';

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { values } = parseArgs({ args: rest, options: { email: { type: 'string' }, name: { type: 'string' } } });
  if (!values.email || (cmd === 'create-user' && !values.name) || (cmd !== 'create-user' && cmd !== 'reset-password')) {
    throw new Error('usage: cli.js create-user --email <e> --name <n> | reset-password --email <e>');
  }
  // No default: a fallback DB would silently create the account somewhere the server never reads.
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required (the same value the server uses)');
  const { db, close } = createDb(process.env.DATABASE_URL);
  try {
    await migrate(db);
    const baseURL = process.env.BASE_URL ?? 'http://localhost:8080';
    const auth = createAuth(db, { baseURL, secret: process.env.BETTER_AUTH_SECRET ?? 'cli-only-secret-not-used-for-hashing-0000' });
    // TONIC_PASSWORD is for tests and scripts; otherwise nobody knows the password until the person sets theirs.
    const password = process.env.TONIC_PASSWORD ?? unknownPassword();
    const { id } =
      cmd === 'create-user'
        ? await createUser(auth, { email: values.email, name: values.name!, password })
        : await resetPassword(auth, values.email, password);
    console.log(cmd === 'create-user' ? `created user ${values.email} (${id})` : `password reset for ${values.email}: signed out everywhere, passkeys removed`);
    if (!process.env.TONIC_PASSWORD) {
      const link = new URL('/set-password', baseURL);
      link.searchParams.set('token', await passwordToken(auth, id));
      console.log(`Send them this link to set their password (it works once, for ${LINK_DAYS} days):\n${link.href}`);
    }
  } finally {
    await close();
  }
}

main().catch((err: unknown) => {
  console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
