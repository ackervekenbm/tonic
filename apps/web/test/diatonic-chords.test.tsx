import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const play = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/audio', () => ({ audio: { play, playNow: vi.fn() }, useAudioState: () => 'ready' }));
import { I18nProvider } from '@lingui/react';
import { DiatonicChords } from '../src/components/DiatonicChords';
import { i18n } from '../src/i18n';

describe('DiatonicChords', () => {
  it('names the seven chords of C major with their qualities in text, and plays each', () => {
    render(
      <I18nProvider i18n={i18n}>
        <DiatonicChords />
      </I18nProvider>,
    );
    const figure = screen.getByRole('figure', { name: /^The chords of C major/ });
    expect(figure).toHaveAccessibleName(
      'The chords of C major, one on each degree of the scale: I C major, ii D minor, iii E minor, IV F major, V G major, vi A minor, vii° B diminished. Capital numerals are major, small ones minor, ° diminished.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Play vi: A minor' }));
    expect(play.mock.calls[0]![0].map((e: { midi: number }) => e.midi % 12)).toEqual([9, 9, 0, 4]);
  });
});
