import pino from 'pino';
import { createApp } from '../src/app.js';
import { createAuth, createUser, toAuthPort } from '../src/auth.js';
import { createDb } from '../src/db/client.js';
import { migrate } from '../src/db/migrate.js';

export const TEST_PASSWORD = 'correct horse battery';
let n = 0;

export async function makeTestApp() {
  const { db } = createDb('pglite://memory');
  await migrate(db);
  const auth = createAuth(db, { baseURL: 'http://localhost', secret: 'test-secret-test-secret-test-secret-1234' });
  const app = createApp({ db, auth: toAuthPort(auth), logger: pino({ level: 'silent' }) });
  const json = { 'content-type': 'application/json' };
  // Creates the user, signs in, and returns request headers carrying the session cookie.
  const signIn = async (email: string) => {
    await createUser(auth, { email, name: email, password: TEST_PASSWORD });
    const res = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { ...json, 'x-forwarded-for': `10.1.0.${++n}` }, // rate-limit memory is shared across test apps
      body: JSON.stringify({ email, password: TEST_PASSWORD }),
    });
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    return { ...json, cookie };
  };
  return { app, db, auth, signIn };
}
