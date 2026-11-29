// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { serve } from '@hono/node-server';
import { mountStatic } from './static.js';
import pino from 'pino';
import { createAuth, toAuthPort } from './auth.js';
import { createApp } from './app.js';
import { createDb } from './db/client.js';
import { migrate } from './db/migrate.js';
import { serverEnvError } from './env.js';

const logger = pino();
const envError = serverEnvError(process.env);
if (envError) {
  logger.fatal(envError);
  process.exit(1);
}
const { DATABASE_URL, BETTER_AUTH_SECRET, BASE_URL = 'http://localhost:8080', PORT = '8080', STATIC_DIR = '../web/dist' } = process.env;

const { db, close } = createDb(DATABASE_URL!); // checked by serverEnvError
await migrate(db);
const auth = createAuth(db, { baseURL: BASE_URL, secret: BETTER_AUTH_SECRET! });
const app = createApp({ db, auth: toAuthPort(auth), logger });

mountStatic(app, STATIC_DIR);

const server = serve({ fetch: app.fetch, port: Number(PORT) }, (info) => logger.info({ port: info.port }, 'listening'));

process.once('SIGTERM', () => {
  logger.info('shutting down');
  server.close(() => void close().then(() => process.exit(0)));
});
