import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { contentSchema, type Content } from './schema';
import { findingHome } from './courses/finding-home';

export * from './schema';

export function loadContent(): Content {
  return contentSchema.parse(findingHome);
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
