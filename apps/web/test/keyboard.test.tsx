// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => [] as string[]);
vi.mock('../src/lib/audio', () => ({
  audio: { playNow: (midi: number, timbre: string) => calls.push(`playNow:${midi}:${timbre}`) },
}));

import { I18nProvider } from '@lingui/react';
import { Keyboard } from '../src/components/Keyboard';
import { i18n } from '../src/i18n';

const ui = (p: Partial<Parameters<typeof Keyboard>[0]> = {}) => (
  <I18nProvider i18n={i18n}>
    <Keyboard labels="none" {...p} />
  </I18nProvider>
);

beforeEach(() => {
  calls.length = 0;
  localStorage.clear();
});

describe('Keyboard', () => {
  it('fades an edge with keys cut off, so a wide keyboard shows it scrolls; takes a group name', () => {
    const client = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    const scrollW = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(400);
    try {
      render(ui({ label: 'Drone note' }));
      const scroller = screen.getByRole('group', { name: 'Drone note' }).parentElement!;
      expect(scroller).toHaveAttribute('data-fade', 'right');
      // A chevron chip at the cut-off edge, no mask over the keys.
      expect(scroller.style.maskImage).toBe('');
      expect(scroller.parentElement!.querySelector('[data-edge="right"]')).not.toBeNull();
      expect(scroller.parentElement!.querySelector('[data-edge="left"]')).toBeNull();
      scroller.scrollLeft = 150;
      fireEvent.scroll(scroller);
      expect(scroller).toHaveAttribute('data-fade', 'left right');
      expect(scroller.parentElement!.querySelectorAll('[data-edge]')).toHaveLength(2);
      // A tap on a chevron scrolls that way.
      const scrollBy = vi.fn();
      scroller.scrollBy = scrollBy;
      // Pressing it never moves focus off a key (its mousedown default is prevented).
      expect(fireEvent.mouseDown(scroller.parentElement!.querySelector('[data-edge="right"]')!)).toBe(false);
      fireEvent.click(scroller.parentElement!.querySelector('[data-edge="right"]')!);
      expect(scrollBy).toHaveBeenCalledWith({ left: 60, behavior: 'smooth' });
      scroller.scrollLeft = 300;
      fireEvent.scroll(scroller);
      expect(scroller).toHaveAttribute('data-fade', 'left');
    } finally {
      client.mockRestore();
      scrollW.mockRestore();
    }
  });

  it('a read-only piano that scrolls is a tab stop, so keys can scroll it; a playable one and one that fits are not', () => {
    const client = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    const scrollW = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(400);
    const scroller = () => screen.getByRole('group').parentElement!;
    try {
      const { unmount } = render(ui({ interactive: false }));
      expect(scroller()).toHaveAttribute('tabindex', '0');
      unmount();
      const playable = render(ui());
      expect(scroller()).not.toHaveAttribute('tabindex');
      playable.unmount();
      scrollW.mockReturnValue(100);
      render(ui({ interactive: false }));
      expect(scroller()).not.toHaveAttribute('tabindex');
    } finally {
      client.mockRestore();
      scrollW.mockRestore();
    }
  });

  it('a chevron jumps, without smooth scrolling, when motion is reduced', () => {
    const client = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    const scrollW = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(400);
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));
    try {
      render(ui());
      const scroller = screen.getByRole('group').parentElement!;
      const scrollBy = vi.fn();
      scroller.scrollBy = scrollBy;
      fireEvent.click(scroller.parentElement!.querySelector('[data-edge="right"]')!);
      expect(scrollBy).toHaveBeenCalledWith({ left: 60, behavior: 'auto' });
    } finally {
      client.mockRestore();
      scrollW.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('updates the fade when the range changes', () => {
    let wide = 400;
    const client = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    const scrollW = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() => wide);
    try {
      const { rerender } = render(ui({ from: 48, to: 71 }));
      const scroller = screen.getByRole('group', { name: 'Keyboard' }).parentElement!;
      expect(scroller).toHaveAttribute('data-fade', 'right');
      wide = 100;
      rerender(ui({ from: 60, to: 64 }));
      expect(scroller).not.toHaveAttribute('data-fade');
    } finally {
      client.mockRestore();
      scrollW.mockRestore();
    }
  });

  it('has no fade when every key fits', () => {
    render(ui());
    expect(screen.getByRole('group', { name: 'Keyboard' }).parentElement).not.toHaveAttribute('data-fade');
  });

  it('centres the marked key in its own scroller, again when it moves, and never scrolls an ancestor', () => {
    const into = vi.fn();
    Element.prototype.scrollIntoView = into;
    // jsdom has no layout: each key 40 px wide at 40 px a step (keys render in pitch order from 48), the scroller 100 px.
    const left = vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
      return [...(this.parentElement?.children ?? [])].indexOf(this) * 40;
    });
    const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(40);
    const client = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    try {
      const { rerender } = render(ui({ marked: 61 }));
      const scroller = screen.getByRole('group', { name: 'Keyboard' }).parentElement!;
      expect(scroller.className).toContain('overflow-x-auto');
      // Its width never comes from the keys, so it can't widen a grid it sits in (the hum keyboard pushed the player sideways).
      expect(scroller.className).toContain('contain-inline-size');
      expect(scroller.scrollLeft).toBe(13 * 40 + 20 - 50);
      rerender(ui({ marked: 64 }));
      expect(scroller.scrollLeft).toBe(16 * 40 + 20 - 50);
      expect(into).not.toHaveBeenCalled();
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
      [left, width, client].forEach((s) => s.mockRestore());
    }
  });

  it('renders 24 keys for 48-71 in a labelled group', () => {
    render(ui());
    expect(screen.getByRole('group', { name: 'Keyboard' })).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(24);
    expect(screen.getAllByRole('button').filter((b) => b.className.includes('absolute'))).toHaveLength(10);
  });

  it('outlines each pressed key while its note sounds, two at once too', () => {
    vi.useFakeTimers();
    try {
      render(ui({ playOnPress: true }));
      const [c, cs] = screen.getAllByRole('button').filter((b) => /^C/.test(b.getAttribute('aria-label')!));
      fireEvent.pointerDown(c!, { button: 0 });
      expect(c).toHaveAttribute('data-sounding');
      fireEvent.pointerDown(cs!, { button: 0 });
      expect(c).toHaveAttribute('data-sounding');
      expect(cs).toHaveAttribute('data-sounding');
      act(() => vi.advanceTimersByTime(600));
      expect(c).not.toHaveAttribute('data-sounding');
      expect(cs).not.toHaveAttribute('data-sounding');
    } finally {
      vi.useRealTimers();
    }
  });

  it('names black keys with both spellings, in either notation', () => {
    const { unmount } = render(ui());
    expect(screen.getByRole('button', { name: 'C♯3 / D♭3' })).toBeInTheDocument();
    unmount();
    localStorage.setItem('tonic.notation', 'fixed-do');
    render(ui());
    expect(screen.getByRole('button', { name: 'do♯3 / re♭3' })).toBeInTheDocument();
  });

  it('plays on pointerdown before onKey, and arrows move focus', () => {
    const onKey = vi.fn(() => calls.push('key'));
    render(ui({ playOnPress: true, onKey }));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'C♯4 / D♭4' }), { button: 0 });
    expect(calls).toEqual(['playNow:61:piano', 'key']);
    const c = screen.getAllByRole('button')[0]!;
    c.focus();
    fireEvent.keyDown(c, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: 'C♯3 / D♭3' })).toHaveFocus();
    const keys = screen.getAllByRole('button');
    fireEvent.keyDown(keys[1]!, { key: 'End' });
    expect(keys.at(-1)).toHaveFocus();
    fireEvent.keyDown(keys.at(-1)!, { key: 'Home' });
    expect(keys[0]).toHaveFocus();
  });

  it('shows black-key names, stacked, only with blackNames', () => {
    const { unmount } = render(ui({ labels: 'names' }));
    expect(screen.queryByText('C♯')).toBeNull();
    unmount();
    render(ui({ labels: 'names', blackNames: true }));
    expect(screen.getAllByText('C♯').length).toBeGreaterThan(0);
    expect(screen.getAllByText('D♭').length).toBeGreaterThan(0);
  });

  it('marks lit keys with aria-current and names degrees', () => {
    render(ui({ labels: 'degrees', keyRef: { tonic: 0, mode: 'major' }, tonicMidi: 60, lit: [64] }));
    const e = screen.getByRole('button', { name: 'E4, degree 3' });
    expect(e).toHaveAttribute('aria-current', 'true');
    // Lit is a fill, never a black outline: its degree's colour, else an accent tint.
    expect(e.querySelector('.ring-4')).toBeNull();
    expect(e.style.backgroundColor).toContain('--degree-3');
  });

  it('shows lit keys without a degree in the accent: a tint on white, an outline on black', () => {
    render(ui({ labels: 'names', lit: [60, 61] }));
    expect(screen.getByRole('button', { name: 'C4' }).style.backgroundColor).toContain('--color-accent');
    expect(screen.getByRole('button', { name: 'C♯4 / D♭4' }).className).toContain('ring-accent');
  });

  it('keeps real piano colours in both themes and its own stacking context, under the tab bar', () => {
    render(ui({ labels: 'names' }));
    expect(screen.getByRole('button', { name: 'C3' }).className).toContain('bg-key-white');
    expect(screen.getByRole('button', { name: 'C♯3 / D♭3' }).className).toContain('bg-key-black');
    expect(screen.getByRole('group', { name: 'Keyboard' }).parentElement!.className).toContain('isolate');
  });

  it('in C minor the E♭ key is degree ♭3, in degree 3\'s colour, said "flat 3"', () => {
    render(ui({ labels: 'degrees', keyRef: { tonic: 0, mode: 'minor' }, tonicMidi: 60, lit: [63] }));
    const eb = screen.getByRole('button', { name: 'E♭4, degree flat 3' });
    expect(eb).toHaveTextContent('♭3');
    expect(eb.style.backgroundColor).toBe('var(--degree-3)');
    expect(screen.getByRole('button', { name: 'E4' })).toBeInTheDocument(); // not in the key
  });
});
