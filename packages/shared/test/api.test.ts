// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { describe, expect, it } from 'vitest';
import { AttemptBatchRequest, AttemptRecord } from '../src';

const valid = {
  id: '018f0000-0000-7000-8000-000000000000',
  skillIds: ['degree-id'],
  templateId: 'degree-id',
  contentVersion: 'abcdefabcdef',
  generatorVersion: 1,
  seed: 1,
  params: {},
  key: 'C:major',
  timbre: 'piano',
  answer: '5',
  correct: true,
  selfGrade: null,
  latencyMs: 900,
  clientTs: '2026-11-10T10:00:00.000Z',
};

describe('AttemptRecord', () => {
  it('accepts a valid fixture', () => expect(AttemptRecord.safeParse(valid).success).toBe(true));
  it('rejects both correct and selfGrade null', () =>
    expect(AttemptRecord.safeParse({ ...valid, correct: null }).success).toBe(false));
  it('rejects negative seed', () =>
    expect(AttemptRecord.safeParse({ ...valid, seed: -1 }).success).toBe(false));
  it('rejects batch of 501', () =>
    expect(AttemptBatchRequest.safeParse({ attempts: Array(501).fill(valid) }).success).toBe(false));
  it('rejects oversized params', () =>
    expect(AttemptRecord.safeParse({ ...valid, params: { x: 'a'.repeat(3000) } }).success).toBe(false));
  it('rejects empty key', () => expect(AttemptRecord.safeParse({ ...valid, key: '' }).success).toBe(false));
  it('rejects non-hex contentVersion', () =>
    expect(AttemptRecord.safeParse({ ...valid, contentVersion: 'zzzzzzzzzzzz' }).success).toBe(false));
});
