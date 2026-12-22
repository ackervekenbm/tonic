// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDb } from '../src/db/client.js';

// PGlite is for one process at a time: a second one's writes are lost.
describe('a PGlite folder', () => {
  let root: string, dir: string, lock: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'tonic-lock-'));
    dir = join(root, 'db');
    lock = `${dir}.lock`;
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('is refused while another running process has it', () => {
    writeFileSync(lock, String(process.ppid));
    expect(() => createDb(`pglite://${dir}`)).toThrow(/in use by another Tonic process/);
    expect(existsSync(dir)).toBe(false);
    expect(readFileSync(lock, 'utf8')).toBe(String(process.ppid));
  });

  it('is taken while open and given back on close', async () => {
    const { close } = createDb(`pglite://${dir}`);
    expect(readFileSync(lock, 'utf8')).toBe(String(process.pid));
    await close();
    expect(existsSync(lock)).toBe(false);
  });

  it('is taken over from a process that died without closing', async () => {
    writeFileSync(lock, String(spawnSync(process.execPath, ['-e', '']).pid));
    const { close } = createDb(`pglite://${dir}`);
    expect(readFileSync(lock, 'utf8')).toBe(String(process.pid));
    await close();
  });
});
