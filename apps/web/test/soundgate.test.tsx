import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  let state = 'locked';
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    set(s: string) {
      state = s;
      listeners.forEach((fn) => fn());
    },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    unlock: vi.fn(async () => {}),
  };
});
vi.mock('../src/lib/audio', async () => {
  const { useSyncExternalStore } = await import('react');
  return { audio: fake, useAudioState: () => useSyncExternalStore(fake.subscribe, fake.getState) };
});

import { I18nProvider } from '@lingui/react';
import { SoundGate } from '../src/components/SoundGate';
import { i18n } from '../src/i18n';

const renderGate = () =>
  render(
    <I18nProvider i18n={i18n}>
      <SoundGate>
        <p>player</p>
      </SoundGate>
    </I18nProvider>,
  );

describe('SoundGate', () => {
  it('shows enable-sound gate when engine is locked', () => {
    renderGate();
    expect(screen.getByRole('button', { name: /tap to enable sound/i })).toBeInTheDocument();
    expect(screen.queryByText('player')).toBeNull();
  });

  it('calls unlock on pointerdown', () => {
    renderGate();
    fireEvent.pointerDown(screen.getByRole('button', { name: /tap to enable sound/i }));
    expect(fake.unlock).toHaveBeenCalledTimes(1);
  });

  it('renders children when state becomes ready, and a resume gate when interrupted', () => {
    renderGate();
    act(() => fake.set('ready'));
    expect(screen.getByText('player')).toBeInTheDocument();
    act(() => fake.set('interrupted'));
    expect(screen.getByRole('button', { name: /sound paused/i })).toBeInTheDocument();
  });
});
