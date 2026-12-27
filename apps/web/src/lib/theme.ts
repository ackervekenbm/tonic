// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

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

const STYLE_KEY = 'tonic.style';

/** The styles in Settings. tokens.css holds their colours; these copies (light, dark) are for the browser bar and the picker. */
export const STYLES = [
  { id: 'lime', ground: ['#fafaf7', '#0b0b0d'], accent: ['#4a710a', '#c0f447'] },
  { id: 'vinyl', ground: ['#f6efe3', '#130d08'], accent: ['#a4420c', '#ff9f57'] },
  { id: 'midnight', ground: ['#eceefb', '#080b1c'], accent: ['#4a3bc4', '#b3a6ff'] },
] as const;
export type StyleId = (typeof STYLES)[number]['id'];

export function getStyle(): StyleId {
  try {
    const v = localStorage.getItem(STYLE_KEY);
    return STYLES.find((s) => s.id === v)?.id ?? 'lime';
  } catch {
    return 'lime';
  }
}

function apply(t: Theme, style: StyleId): void {
  const root = document.documentElement;
  root.dataset.style = style;
  const [light, dark] = STYLES.find((s) => s.id === style)!.ground;
  if (t === 'system') delete root.dataset.theme;
  else root.dataset.theme = t;
  // Keep native controls (scrollbars, form fields) in step with the choice.
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', t === 'system' ? 'dark light' : t);
  // Explicit choice: both theme-color metas take that theme's background; system restores each to its own scheme.
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = (t === 'system' ? m.media.includes('dark') : t === 'dark') ? dark : light;
  });
}

/** Apply the stored theme and style; called before the first render. */
export const applyTheme = (): void => apply(getTheme(), getStyle());

export function setTheme(t: Theme): void {
  try {
    localStorage.setItem(KEY, t);
  } catch {
    // Not persisted; the choice still applies for this visit.
  }
  apply(t, getStyle());
}

export function setStyle(id: StyleId): void {
  try {
    localStorage.setItem(STYLE_KEY, id);
  } catch {
    // Not persisted; the choice still applies for this visit.
  }
  apply(getTheme(), id);
}
