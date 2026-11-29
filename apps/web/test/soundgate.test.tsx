// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  let state = 'locked';
  const stop = vi.fn();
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
    stop,
    play: vi.fn<(events: unknown[]) => { startsAt: number; endsAt: number; stop(): void }>(function () {
      return { startsAt: 0, endsAt: 1, stop };
    }),
  };
});
vi.mock('../src/lib/audio', async () => {
  const { useSyncExternalStore } = await import('react');
  return { audio: fake, useAudioState: () => useSyncExternalStore(fake.subscribe, fake.getState) };
});

import { I18nProvider } from '@lingui/react';
import { SoundGate } from '../src/components/SoundGate';
import { i18n } from '../src/i18n';
import { clearAudioChecked, setAudioChecked } from '../src/lib/audioCheck';
import { clearTapOffset, setTapOffset } from '../src/lib/tapOffset';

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
    setAudioChecked();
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

  describe('audio check', () => {
    beforeEach(() => {
      clearAudioChecked();
      fake.play.mockClear();
      fake.stop.mockClear();
      fake.set('ready');
    });
    const ua = (v: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(v);

    it('asks first, plays a chord, and focuses the question', () => {
      renderGate();
      const stop = fake.stop;
      const q = screen.getByRole('heading', { name: 'Did you hear a chord?' });
      expect(q).toHaveFocus();
      expect(screen.queryByText('player')).toBeNull();
      expect(fake.play).toHaveBeenCalledTimes(1);
      expect(fake.play.mock.calls[0]![0]).toHaveLength(4);
      fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
      expect(fake.play).toHaveBeenCalledTimes(2);
      expect(stop).toHaveBeenCalledTimes(1); // the first chord is cut off
    });

    it('Yes offers tap calibration; Skip for now remembers the device and shows the player', () => {
      renderGate();
      fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
      expect(screen.getByRole('heading', { name: /Calibrate taps — needed for rhythm lessons/ })).toHaveFocus();
      expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
      expect(localStorage.getItem('tonic.audioChecked')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
      expect(screen.getByText('player')).toBeInTheDocument();
      expect(localStorage.getItem('tonic.audioChecked')).toBe('1');
    });

    it('a calibrated device skips the offer', () => {
      setTapOffset(120);
      renderGate();
      fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
      expect(screen.getByText('player')).toBeInTheDocument();
      clearTapOffset();
    });

    it('No shows tips (Silent mode on iPhone) and a way to continue', () => {
      const spy = ua('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)');
      renderGate();
      fireEvent.click(screen.getByRole('button', { name: 'No, nothing' }));
      expect(screen.getByText('Turn the volume up.')).toBeInTheDocument();
      expect(screen.getByText('Turn the volume up.').closest('ul')).toHaveFocus();
      expect(screen.getByText(/Silent mode/i)).toBeInTheDocument();
      expect(screen.getByText('Headphones help you hear small differences.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Yes, I hear it now' }));
      fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
      expect(screen.getByText('player')).toBeInTheDocument();
      spy.mockRestore();
    });

    it('no silent-switch tip off iOS', () => {
      const spy = ua('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
      renderGate();
      fireEvent.click(screen.getByRole('button', { name: 'No, nothing' }));
      expect(screen.queryByText(/Silent mode/i)).toBeNull();
      spy.mockRestore();
    });

    it('skips the check when already done, and for the compact gate', () => {
      setAudioChecked();
      renderGate();
      expect(screen.getByText('player')).toBeInTheDocument();
      clearAudioChecked();
      render(
        <I18nProvider i18n={i18n}>
          <SoundGate size="compact">
            <p>example</p>
          </SoundGate>
        </I18nProvider>,
      );
      expect(screen.getByText('example')).toBeInTheDocument();
    });
  });
});
