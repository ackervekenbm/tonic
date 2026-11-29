// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

export type Theme = 'system' | 'dark' | 'light';
const KEY = 'tonic.theme';

// Storage can throw (private mode, blocked site data); an unknown value reads as system.
export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'dark' || v === 'light' ? v : 'system';
  } catch {
    return 'system';
  }
}

const BG = { dark: '#0b0b0d', light: '#fafaf7' } as const;

function apply(t: Theme): void {
  const root = document.documentElement;
  if (t === 'system') delete root.dataset.theme;
  else root.dataset.theme = t;
  // Keep native controls (scrollbars, form fields) in step with the choice.
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', t === 'system' ? 'dark light' : t);
  // Explicit choice: both theme-color metas take that theme's background; system restores each to its own scheme.
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const own = m.media.includes('dark') ? 'dark' : 'light';
    m.content = BG[t === 'system' ? own : t];
  });
}

/** Apply the stored theme; called before the first render. */
export const applyTheme = (): void => apply(getTheme());

export function setTheme(t: Theme): void {
  try {
    localStorage.setItem(KEY, t);
  } catch {
    // Not persisted; the choice still applies for this visit.
  }
  apply(t);
}
