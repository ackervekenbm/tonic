/** Why the server can't start with this environment, or null when it can. */
export function serverEnvError(env: Record<string, string | undefined>): string | null {
  if (!env.DATABASE_URL || !env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32)
    return 'DATABASE_URL and BETTER_AUTH_SECRET (>= 32 chars) are required';
  // Auth cookies and trusted origins derive from BASE_URL; a localhost default would break logins in production.
  if (env.NODE_ENV === 'production' && !env.BASE_URL) return 'BASE_URL is required when NODE_ENV=production';
  return null;
}
