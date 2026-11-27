import { fireEvent, render, screen } from '@testing-library/react';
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
  it('renders 24 keys for 48-71 in a labelled group', () => {
    render(ui());
    expect(screen.getByRole('group', { name: 'Keyboard' })).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(24);
    expect(screen.getAllByRole('button').filter((b) => b.className.includes('absolute'))).toHaveLength(10);
  });

  it('names black keys with both spellings, in either notation', () => {
    const { unmount } = render(ui());
    expect(screen.getAllByRole('button', { name: 'C♯ / D♭' })[0]!).toBeInTheDocument();
    unmount();
    localStorage.setItem('tonic.notation', 'fixed-do');
    render(ui());
    expect(screen.getAllByRole('button', { name: 'do♯ / re♭' })[0]!).toBeInTheDocument();
  });

  it('plays on pointerdown before onKey, and arrows move focus', () => {
    const onKey = vi.fn(() => calls.push('key'));
    render(ui({ playOnPress: true, onKey }));
    fireEvent.pointerDown(screen.getAllByRole('button', { name: 'C♯ / D♭' })[1]!, { button: 0 });
    expect(calls).toEqual(['playNow:61:piano', 'key']);
    const c = screen.getAllByRole('button')[0]!;
    c.focus();
    fireEvent.keyDown(c, { key: 'ArrowRight' });
    expect(screen.getAllByRole('button', { name: 'C♯ / D♭' })[0]!).toHaveFocus();
  });

  it('marks lit keys with aria-current and names degrees', () => {
    render(ui({ labels: 'degrees', keyRef: { tonic: 0, mode: 'major' }, tonicMidi: 60, lit: [64] }));
    const e = screen.getAllByRole('button', { name: 'E, degree 3' }).find((b) => b.hasAttribute('aria-current'))!;
    expect(e).toHaveAttribute('aria-current', 'true');
    expect(e.className).toContain('ring-4');
  });
});
