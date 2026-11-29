// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

const KEY = 'tonic.persistAsked';

/**
 * Asks the browser once per device to keep this origin's storage (the attempt log) from eviction.
 * Never throws; a storage or persist() failure means "not asked yet", so the next call tries again.
 */
export async function requestPersistence(): Promise<boolean> {
  let asked = false;
  try {
    asked = localStorage.getItem(KEY) !== null;
  } catch {
    /* blocked storage: ask anyway */
  }
  if (asked || !navigator.storage?.persist) return false;
  try {
    const granted = await navigator.storage.persist();
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* try again next time */
    }
    return granted;
  } catch {
    return false;
  }
}
