// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

/** Why the server can't start with this environment, or null when it can. */
export function serverEnvError(env: Record<string, string | undefined>): string | null {
  if (!env.DATABASE_URL || !env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32)
    return 'DATABASE_URL and BETTER_AUTH_SECRET (>= 32 chars) are required';
  // Auth cookies and trusted origins derive from BASE_URL; a localhost default would break logins in production.
  if (env.NODE_ENV === 'production' && !env.BASE_URL) return 'BASE_URL is required when NODE_ENV=production';
  if (env.BASE_URL) {
    // Passkeys (WebAuthn) and secure cookies need https; browsers only exempt localhost.
    let url: URL;
    try {
      url = new URL(env.BASE_URL);
    } catch {
      return `BASE_URL is not a valid URL: ${env.BASE_URL}`;
    }
    if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname))
      return 'BASE_URL must use https (http is allowed only for localhost or 127.0.0.1)';
  }
  return null;
}
