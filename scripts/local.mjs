// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

// Runs the built app on this machine: `pnpm start`, `pnpm user:add <email> <name>` and
// `pnpm user:password <email>` (both print a one-time link to set the password). The database lives in .data/db and the sign-in key in .data/secret,
// made once so a restart keeps everyone signed in. Any variable already set in the environment wins.
import { spawn } from 'node:child_process';
import console from 'node:console';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = join(root, '.data');
const secretFile = join(data, 'secret');
const api = join(root, 'apps/api/dist');

if (!existsSync(join(api, 'server.js'))) {
  console.error('Build first: pnpm install && pnpm build');
  process.exit(1);
}
mkdirSync(data, { recursive: true });
if (!existsSync(secretFile)) writeFileSync(secretFile, randomBytes(32).toString('hex'), { mode: 0o600 });

const env = {
  DATABASE_URL: `pglite://${join(data, 'db')}`,
  BETTER_AUTH_SECRET: readFileSync(secretFile, 'utf8').trim(),
  STATIC_DIR: join(root, 'apps/web/dist'),
  ...process.env,
};
const [cmd, ...args] = process.argv.slice(2);
const run = (file, argv) =>
  spawn(process.execPath, [join(api, file), ...argv], { env, stdio: 'inherit' }).on('exit', (code) => process.exit(code ?? 1));

if (cmd === 'start') {
  console.log(`Tonic on ${env.BASE_URL ?? 'http://localhost:8080'}`);
  run('server.js', []);
} else if (cmd === 'user' && args.length === 2) {
  run('cli.js', ['create-user', '--email', args[0], '--name', args[1]]);
} else if (cmd === 'password' && args.length === 1) {
  run('cli.js', ['reset-password', '--email', args[0]]);
} else {
  console.error('usage: pnpm start | pnpm user:add <email> "<name>" | pnpm user:password <email>');
  process.exit(1);
}
