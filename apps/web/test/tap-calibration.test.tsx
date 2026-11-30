// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
  now: 0,
  stop: vi.fn(),
  play: vi.fn(() => ({ startsAt: 0, endsAt: 9, stop: fake.stop })),
  currentTime: () => 0,
  audioTimeAt: () => fake.now,
  latency: 0,
  outputLatency: () => fake.latency,
  state: 'ready',
  resumesTo: 'ready',
  getState: () => fake.state,
  unlock: vi.fn(async (): Promise<void> => void (fake.state = fake.resumesTo)),
}));
vi.mock('../src/lib/audio', () => ({ audio: fake, useAudioState: () => fake.state }));

import { I18nProvider } from '@lingui/react';
import { TapCalibration } from '../src/components/TapCalibration';
import { i18n } from '../src/i18n';
import { clearTapOffset, getTapOffset, setTapOffset } from '../src/lib/tapOffset';

const BEAT = 60 / 90;
const show = (onDone = vi.fn()) => {
  const r = render(
    <I18nProvider i18n={i18n}>
      <TapCalibration onDone={onDone} />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  return { ...r, onDone };
};
// Taps at the given clicks, `late` s after each; the fake clock maps every tap to that time.
const tapAt = (clicks: number[], late: number, tap: () => void) =>
  clicks.forEach((i) => {
    fake.now = i * BEAT + late;
    tap();
  });
const all = [...Array(12).keys()];

beforeEach(() => {
  vi.useFakeTimers();
  clearTapOffset();
  fake.play.mockClear();
  fake.stop.mockClear();
  fake.latency = 0;
});
afterEach(() => vi.useRealTimers());

describe('TapCalibration', () => {
  it('with sound locked, Start unlocks it and then plays the clicks (no sound pill)', async () => {
    fake.state = 'locked';
    render(
      <I18nProvider i18n={i18n}>
        <TapCalibration />
      </I18nProvider>,
    );
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    expect(fake.unlock).toHaveBeenCalled();
    expect(fake.play).toHaveBeenCalledWith(expect.any(Array), 'click');
    fake.state = 'ready';
  });

  it('when unlock leaves the context interrupted, plays nothing and asks for Start again', async () => {
    fake.state = 'locked';
    fake.resumesTo = 'interrupted';
    render(
      <I18nProvider i18n={i18n}>
        <TapCalibration />
      </I18nProvider>,
    );
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start' })));
    expect(fake.play).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Sound paused — tap Start again');
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
    fake.state = 'ready';
    fake.resumesTo = 'ready';
  });

  it('Try again with sound still paused shows only the paused message, not the last result', async () => {
    show(); // a run with no taps ends "Let's try that again"
    act(() => void vi.advanceTimersByTime(10_000));
    expect(screen.getByRole('status')).toHaveTextContent("Let's try that again");
    fake.state = 'interrupted';
    fake.resumesTo = 'interrupted';
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })));
    expect(screen.getByRole('status')).toHaveTextContent(/^Sound paused — tap Start again$/);
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    fake.state = 'ready';
    fake.resumesTo = 'ready';
  });

  it('keeps Start tappable while sounds load, and stops a run whose sound pauses', async () => {
    fake.state = 'locked';
    let resolve = () => {};
    fake.unlock.mockImplementationOnce(() => new Promise<void>((r) => (resolve = r)));
    const { rerender } = render(
      <I18nProvider i18n={i18n}>
        <TapCalibration />
      </I18nProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const loading = screen.getByRole('button', { name: 'Loading sounds…' });
    expect(loading).toBeEnabled();
    await act(async () => fireEvent.click(loading)); // a second unlock, which resumes
    resolve();
    expect(fake.play).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Tap' })).toBeInTheDocument();
    fake.state = 'interrupted';
    rerender(
      <I18nProvider i18n={i18n}>
        <TapCalibration />
      </I18nProvider>,
    );
    expect(fake.stop).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Tap' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Sound paused — tap Start again');
    fake.state = 'ready';
  });

  it('plays 12 clicks at 90 bpm; taps 180 ms late store 180 for the device', () => {
    const { onDone } = show();
    expect(fake.play).toHaveBeenCalledWith(expect.any(Array), 'click');
    const [events] = fake.play.mock.calls[0] as unknown as [{ time: number }[]];
    expect(events).toHaveLength(12);
    events.forEach((e, i) => expect(e.time).toBeCloseTo(i * BEAT));
    const tap = screen.getByRole('button', { name: 'Tap' });
    expect(tap).toHaveFocus();
    tapAt(all, 0.18, () => fireEvent.pointerDown(tap));
    act(() => void vi.advanceTimersByTime(10_000));
    expect(getTapOffset()).toBe(180);
    expect(localStorage.getItem('tonic.tapOffsetMs')).toBe('180');
    expect(onDone).toHaveBeenCalledWith(180);
    expect(screen.getByRole('status')).toHaveTextContent('Calibrated for this device: your taps land about 180 ms after the click.');
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus();
  });

  it('Space taps count, without scrolling the page', () => {
    show();
    tapAt(all.slice(4), 0.1, () => {
      const e = new KeyboardEvent('keydown', { code: 'Space', key: ' ', cancelable: true });
      window.dispatchEvent(e);
      expect(e.defaultPrevented).toBe(true);
    });
    act(() => void vi.advanceTimersByTime(10_000));
    expect(getTapOffset()).toBe(100);
  });

  it('Space on another button is that button\'s, not a tap', () => {
    show();
    const space = (el: EventTarget) => {
      const e = new KeyboardEvent('keydown', { code: 'Space', key: ' ', cancelable: true, bubbles: true });
      el.dispatchEvent(e);
      return e.defaultPrevented;
    };
    tapAt([4, 5, 6, 7, 8], 0.1, () => space(window));
    const other = document.body.appendChild(document.createElement('button'));
    fake.now = 9 * BEAT + 0.1;
    expect(space(other)).toBe(false); // a sixth tap would calibrate
    other.remove();
    act(() => void vi.advanceTimersByTime(10_000));
    expect(getTapOffset()).toBeNull();
  });

  it('fewer than 6 matched taps asks again and keeps the old offset', () => {
    setTapOffset(50);
    const { onDone } = show();
    tapAt([4, 5, 6, 7, 8], 0.18, () => fireEvent.pointerDown(screen.getByRole('button', { name: 'Tap' })));
    act(() => void vi.advanceTimersByTime(10_000));
    expect(screen.getByRole('status')).toHaveTextContent("Let's try that again");
    expect(getTapOffset()).toBe(50);
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(fake.play).toHaveBeenCalledTimes(2);
  });

  it('a late device (Bluetooth, 300 ms output latency) is scored after its last click is heard', () => {
    fake.latency = 0.3;
    show();
    act(() => void vi.advanceTimersByTime((11 * BEAT + 0.65) * 1000)); // past the last click + tail, not + latency
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    act(() => void vi.advanceTimersByTime(300));
    expect(screen.getByRole('status')).toHaveTextContent("Let's try that again");
  });

  it('unmounting mid-run stops the clicks, its timers and the Space listener', () => {
    const { unmount } = show();
    const running = vi.getTimerCount(); // 12 clicks + scoring, plus React's own
    expect(running).toBeGreaterThanOrEqual(13);
    unmount();
    expect(fake.stop).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBeLessThanOrEqual(running - 13);
    const e = new KeyboardEvent('keydown', { code: 'Space', cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
  });
});
