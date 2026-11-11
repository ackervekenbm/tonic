import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
const gate = () => screen.getByRole('button', { name: /tap to enable sound/i });

describe('SoundGate', () => {
  beforeEach(() => {
    fake.set('locked');
    fake.unlock.mockReset().mockResolvedValue(undefined);
  });

  it('shows enable-sound gate when engine is locked', () => {
    renderGate();
    expect(gate()).toBeInTheDocument();
    expect(screen.queryByText('player')).toBeNull();
  });

  it('compact gate is an inline button, not a half-screen block', () => {
    render(
      <I18nProvider i18n={i18n}>
        <SoundGate size="compact">
          <p>player</p>
        </SoundGate>
      </I18nProvider>,
    );
    expect(gate().className).not.toMatch(/min-h-|w-full/);
    fireEvent.click(gate(), { detail: 1 });
    expect(fake.unlock).toHaveBeenCalledTimes(1);
  });

  it('the default gate fills the player area', () => {
    renderGate();
    expect(gate().className).toMatch(/min-h-\[50vh\]/);
  });

  it('calls unlock on pointerdown', () => {
    renderGate();
    fireEvent.pointerDown(gate());
    expect(fake.unlock).toHaveBeenCalledTimes(1);
  });

  // Touch pointerdown is not a user activation; the click that follows is.
  it('calls unlock on click too (tap and keyboard)', () => {
    renderGate();
    fireEvent.pointerDown(gate());
    fireEvent.click(gate(), { detail: 1 }); // a tap-generated click, not keyboard
    expect(fake.unlock).toHaveBeenCalledTimes(2);
  });

  it('stays locked and logs when unlock rejects', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.unlock.mockRejectedValue(new Error('NotAllowedError'));
    renderGate();
    await act(async () => void fireEvent.click(gate(), { detail: 1 }));
    expect(log).toHaveBeenCalled();
    expect(gate()).toBeInTheDocument();
    log.mockRestore();
  });

  it('renders children when state becomes ready, and a resume gate when interrupted', () => {
    renderGate();
    act(() => fake.set('ready'));
    expect(screen.getByText('player')).toBeInTheDocument();
    act(() => fake.set('interrupted'));
    expect(screen.getByRole('button', { name: /sound paused/i })).toBeInTheDocument();
  });
});
