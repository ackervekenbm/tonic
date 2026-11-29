// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

const KEY = 'tonic.reloaded';

/**
 * After a deploy the new service worker deletes the old build's chunks under the running page, so the
 * next lazy route import fails (`vite:preloadError`). Reload once to pick up the new build; a second
 * failure in the same tab falls through to the route's error screen instead of looping.
 */
export function reloadOnceOnPreloadError(e: Event, reload: () => void = () => location.reload()): void {
  try {
    if (sessionStorage.getItem(KEY)) return;
    sessionStorage.setItem(KEY, '1');
  } catch {
    return; // blocked storage: no loop guard, so no reload
  }
  e.preventDefault();
  reload();
}

/** The app rendered a route: a later stale chunk may reload again. */
export function clearReloaded(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* blocked storage */
  }
}
