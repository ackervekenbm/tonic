import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, getTheme, setTheme } from '../src/lib/theme';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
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
});
