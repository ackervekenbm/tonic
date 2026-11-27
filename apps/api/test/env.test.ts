import { describe, expect, it } from 'vitest';
import { serverEnvError } from '../src/env.js';

const ok = { DATABASE_URL: 'postgres://x', BETTER_AUTH_SECRET: 's'.repeat(32) };

describe('serverEnvError', () => {
  it('accepts a complete dev env without BASE_URL', () => expect(serverEnvError(ok)).toBeNull());
  it('requires DATABASE_URL and a long secret', () => {
    expect(serverEnvError({ ...ok, DATABASE_URL: undefined })).toMatch(/DATABASE_URL/);
    expect(serverEnvError({ ...ok, BETTER_AUTH_SECRET: 'short' })).toMatch(/BETTER_AUTH_SECRET/);
  });
  it('requires BASE_URL in production', () => {
    expect(serverEnvError({ ...ok, NODE_ENV: 'production' })).toMatch(/BASE_URL/);
    expect(serverEnvError({ ...ok, NODE_ENV: 'production', BASE_URL: 'https://t.example' })).toBeNull();
  });
});
