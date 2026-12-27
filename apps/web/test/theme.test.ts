// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, getStyle, getTheme, setStyle, setTheme } from '../src/lib/theme';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.style;
});

describe('theme', () => {
  it('reads unknown values as system', () => {
    localStorage.setItem('tonic.theme', 'neon');
    expect(getTheme()).toBe('system');
  });

  it('survives throwing storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(getTheme()).toBe('system');
    expect(() => setTheme('dark')).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('keeps the color-scheme meta in step and applies the stored theme', () => {
    const meta = document.createElement('meta');
    meta.name = 'color-scheme';
    meta.content = 'dark light';
    document.head.append(meta);
    setTheme('light');
    expect(meta.content).toBe('light');
    setTheme('system');
    expect(meta.content).toBe('dark light');
    localStorage.setItem('tonic.theme', 'dark');
    applyTheme();
    expect(document.documentElement.dataset.theme).toBe('dark');
    meta.remove();
  });

  it('sets both theme-color metas for an explicit theme and restores them for system', () => {
    const metas = (['dark', 'light'] as const).map((s) => {
      const m = document.createElement('meta');
      m.name = 'theme-color';
      m.media = `(prefers-color-scheme: ${s})`;
      m.content = s === 'dark' ? '#0b0b0d' : '#fafaf7';
      document.head.append(m);
      return m;
    });
    setTheme('light');
    expect(metas.map((m) => m.content)).toEqual(['#fafaf7', '#fafaf7']);
    setTheme('dark');
    expect(metas.map((m) => m.content)).toEqual(['#0b0b0d', '#0b0b0d']);
    setTheme('system');
    expect(metas.map((m) => m.content)).toEqual(['#0b0b0d', '#fafaf7']);
    setStyle('vinyl');
    expect(document.documentElement.dataset.style).toBe('vinyl');
    expect(metas.map((m) => m.content)).toEqual(['#130d08', '#f6efe3']);
    localStorage.setItem('tonic.style', 'neon');
    expect(getStyle()).toBe('lime');
    for (const m of metas) m.remove();
  });
});
