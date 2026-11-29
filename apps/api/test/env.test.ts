// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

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
  it('requires an https BASE_URL except on localhost', () => {
    expect(serverEnvError({ ...ok, BASE_URL: 'http://t.example' })).toMatch(/https/);
    expect(serverEnvError({ ...ok, BASE_URL: 'http://192.168.1.5:8080' })).toMatch(/https/);
    expect(serverEnvError({ ...ok, BASE_URL: 'not a url' })).toMatch(/BASE_URL/);
    expect(serverEnvError({ ...ok, BASE_URL: 'http://localhost:8080' })).toBeNull();
    expect(serverEnvError({ ...ok, BASE_URL: 'http://127.0.0.1:8080' })).toBeNull();
    expect(serverEnvError({ ...ok, NODE_ENV: 'production', BASE_URL: 'http://localhost:8080' })).toBeNull();
  });
});
