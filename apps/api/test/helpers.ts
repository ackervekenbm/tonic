import pino from 'pino';
import { createApp, type AuthPort } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { migrate } from '../src/db/migrate.js';
import { user } from '../src/db/schema.js';

const fakeAuth: AuthPort = {
  async getSession(headers) {
    const id = headers.get('x-test-user');
    return id ? { user: { id } } : null;
  },
  async handler() {
    return new Response('not implemented', { status: 501 });
  },
};

export async function makeTestApp() {
  const { db } = createDb('pglite://memory');
  await migrate(db);
  const app = createApp({ db, auth: fakeAuth, logger: pino({ level: 'silent' }) });
  const seen = new Set<string>();
  // Rows are inserted lazily by `as` callers via ensureUser (FK on attempts.user_id).
  const as = (userId: string) => {
    if (!seen.has(userId)) {
      seen.add(userId);
      pending.push(db.insert(user).values({ id: userId, name: userId, email: `${userId}@test.local` }));
    }
    return { 'x-test-user': userId, 'content-type': 'application/json' };
  };
  const pending: PromiseLike<unknown>[] = [];
  const ready = async () => {
    await Promise.all(pending.splice(0));
  };
  return { app, db, as, ready };
}
