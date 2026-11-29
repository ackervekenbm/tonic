// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { z } from 'zod';

export const AttemptRecord = z
  .object({
    id: z.uuid({ version: 'v7' }),
    skillIds: z.array(z.string().min(1)).min(1).max(8),
    templateId: z.string().min(1).max(100),
    contentVersion: z.string().regex(/^[0-9a-f]{12}$/),
    generatorVersion: z.number().int().positive(),
    seed: z.number().int().min(0).max(4294967295),
    params: z.record(z.string(), z.unknown()).refine((p) => JSON.stringify(p).length <= 2048),
    key: z.string().min(1).max(20),
    timbre: z.string().min(1).max(20),
    answer: z.string().min(1).max(50),
    correct: z.boolean().nullable(),
    selfGrade: z.enum(['nailed', 'close', 'missed']).nullable(),
    latencyMs: z.number().int().min(0).max(600000),
    clientTs: z.iso.datetime(),
  })
  .refine((a) => (a.correct === null) !== (a.selfGrade === null));
export type AttemptRecord = z.infer<typeof AttemptRecord>;

export const AttemptBatchRequest = z.object({ attempts: z.array(AttemptRecord).min(1).max(500) });
export type AttemptBatchRequest = z.infer<typeof AttemptBatchRequest>;
export const AttemptBatchResponse = z.object({ accepted: z.array(z.uuid()) });
export type AttemptBatchResponse = z.infer<typeof AttemptBatchResponse>;
export const AttemptListResponse = z.object({
  attempts: z.array(AttemptRecord),
  /** Opaque cursor positioned after this page; pass it back as `cursor`. Null only when there is no position yet. */
  next: z.string().nullable(),
});
export type AttemptListResponse = z.infer<typeof AttemptListResponse>;

/** All the server keeps of a song: its file's SHA-256, the title the learner typed and the key they verified. Never audio or anything derived from it. */
export const SongFingerprint = z.string().regex(/^[0-9a-f]{64}$/);
export const SongPut = z.strictObject({
  title: z.string().trim().min(1).max(100),
  verifiedKey: z.string().regex(/^[A-G](#|b)?:(major|minor|mixolydian|dorian)$/).nullable(),
  updatedAt: z.iso.datetime(),
});
export type SongPut = z.infer<typeof SongPut>;
export const SongMeta = SongPut.extend({ fingerprint: SongFingerprint });
export type SongMeta = z.infer<typeof SongMeta>;
export const SongListResponse = z.object({ songs: z.array(SongMeta) });
export type SongListResponse = z.infer<typeof SongListResponse>;
