// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const play = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/audio', () => ({ audio: { play, playNow: vi.fn() }, useAudioState: () => 'ready' }));
import { I18nProvider } from '@lingui/react';
import { DiatonicChords } from '../src/components/DiatonicChords';
import { i18n } from '../src/i18n';

describe('DiatonicChords', () => {
  it('names the seven chords of C major with their qualities, spoken by degree number, and plays each', () => {
    render(
      <I18nProvider i18n={i18n}>
        <DiatonicChords />
      </I18nProvider>,
    );
    const figure = screen.getByRole('figure', { name: /^The chords of C major/ });
    expect(figure).toHaveAccessibleName(
      'The chords of C major, one on each degree of the scale: chord 1, C major; chord 2, D minor; chord 3, E minor; chord 4, F major; chord 5, G major; chord 6, A minor; chord 7, B diminished.',
    );
    // The numerals stay on screen.
    expect(figure).toHaveTextContent('vii° B diminished. Capital numerals are major');
    fireEvent.click(screen.getByRole('button', { name: 'Play chord 6: A minor' }));
    expect(play.mock.calls[0]![0].map((e: { midi: number }) => e.midi % 12)).toEqual([9, 9, 0, 4]);
  });
});
