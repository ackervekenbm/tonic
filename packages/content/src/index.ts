// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { contentSchema, type Content } from './schema';
import { chords } from './courses/chords';
import { findingHome } from './courses/finding-home';
import { melody } from './courses/melody';
import { minorModes } from './courses/minor-modes';
import { notesKeyboard } from './courses/notes-keyboard';
import { realSongs } from './courses/real-songs';

// Course order is the order learners meet them.
const COURSES = [notesKeyboard, findingHome, melody, minorModes, chords, realSongs];

export * from './schema';

export function loadContent(): Content {
  return contentSchema.parse({
    courses: COURSES.flatMap((c) => c.courses),
    lessons: COURSES.flatMap((c) => c.lessons),
    templates: COURSES.flatMap((c) => c.templates),
    skills: COURSES.flatMap((c) => c.skills),
  });
}

const canonical = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(canonical)
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical((v as Record<string, unknown>)[k])]))
      : v;

export function contentVersion(c: Content): string {
  return bytesToHex(sha256(new TextEncoder().encode(JSON.stringify(canonical(c))))).slice(0, 12);
}
