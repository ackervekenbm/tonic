// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { parseArgs } from 'node:util';
import { createAuth, createUser, resetPassword } from './auth.js';
import { createDb } from './db/client.js';
import { migrate } from './db/migrate.js';

async function readPassword(): Promise<string> {
  if (process.env.TONIC_PASSWORD) return process.env.TONIC_PASSWORD;
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    let data = '';
    for await (const chunk of stdin) data += chunk;
    return data.replace(/\r?\n$/, '');
  }
  process.stderr.write('Password: ');
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return new Promise((resolve) => {
    let pw = '';
    stdin.on('data', (ch: string) => {
      for (const c of ch) {
        if (c === '\r' || c === '\n' || c === '\u0004') {
          stdin.setRawMode(false);
          stdin.pause();
          process.stderr.write('\n');
          return resolve(pw);
        }
        if (c === '\u0003') process.exit(130);
        if (c === '\u007f' || c === '\b') pw = pw.slice(0, -1);
        else pw += c;
      }
    });
  });
}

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
    const auth = createAuth(db, {
      baseURL: process.env.BASE_URL ?? 'http://localhost:8080',
      secret: process.env.BETTER_AUTH_SECRET ?? 'cli-only-secret-not-used-for-hashing-0000',
    });
    const password = await readPassword();
    if (cmd === 'create-user') {
      const { id } = await createUser(auth, { email: values.email, name: values.name!, password });
      console.log(`created user ${values.email} (${id})`);
    } else {
      await resetPassword(auth, values.email, password);
      console.log(`password reset for ${values.email}`);
    }
  } finally {
    await close();
  }
}

main().catch((err: unknown) => {
  console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
