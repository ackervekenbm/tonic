import { passkey } from '@better-auth/passkey';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer } from 'better-auth/plugins';
import type { AuthPort } from './app.js';
import type { Db } from './db/client.js';
import * as schema from './db/schema.js';

export function createAuth(db: Db, opts: { baseURL: string; secret: string }) {
  return betterAuth({
    baseURL: opts.baseURL,
    secret: opts.secret,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
    rateLimit: { enabled: true },
    // Caddy overwrites client XFF and the container publishes no host port, so XFF is trustworthy.
    advanced: { ipAddress: { ipAddressHeaders: ['x-forwarded-for'] } },
    // Registering a passkey requires a session (the plugin default), so sign-up stays closed.
    plugins: [bearer(), passkey({ rpID: new URL(opts.baseURL).hostname, rpName: 'Tonic', origin: new URL(opts.baseURL).origin })],
  });
}
export type Auth = ReturnType<typeof createAuth>;

// Server-side only: Better Auth's internals bypass `disableSignUp`.
export async function createUser(auth: Auth, input: { email: string; name: string; password: string }): Promise<{ id: string }> {
  const ctx = await auth.$context;
  const email = input.email.trim().toLowerCase();
  if (input.password.length < ctx.password.config.minPasswordLength) {
    throw new Error(`password must be at least ${ctx.password.config.minPasswordLength} characters`);
  }
  if (await ctx.internalAdapter.findUserByEmail(email)) throw new Error(`user already exists: ${email}`);
  const user = await ctx.internalAdapter.createUser({ email, name: input.name, emailVerified: false }, { method: 'admin' });
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: 'credential',
    accountId: user.id,
    password: await ctx.password.hash(input.password),
  });
  return { id: user.id };
}

export async function resetPassword(auth: Auth, email: string, password: string): Promise<void> {
  const ctx = await auth.$context;
  if (password.length < ctx.password.config.minPasswordLength) {
    throw new Error(`password must be at least ${ctx.password.config.minPasswordLength} characters`);
  }
  const found = await ctx.internalAdapter.findUserByEmail(email.trim().toLowerCase());
  if (!found) throw new Error(`unknown user: ${email}`);
  await ctx.internalAdapter.updatePassword(found.user.id, await ctx.password.hash(password));
  await ctx.internalAdapter.deleteUserSessions(found.user.id);
}

export function toAuthPort(auth: Auth): AuthPort {
  return { getSession: (headers) => auth.api.getSession({ headers }), handler: (req) => auth.handler(req) };
}
