// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '@lingui/react';
import { CircleOfFifths } from '../src/components/CircleOfFifths';
import { i18n } from '../src/i18n';
import { setNotation } from '../src/lib/notation';

const ui = (highlight?: string) =>
  render(
    <I18nProvider i18n={i18n}>
      <CircleOfFifths highlight={highlight} />
    </I18nProvider>,
  );

beforeEach(() => localStorage.clear());

describe('CircleOfFifths', () => {
  it('twelve keys in fifths order with their signatures, summed up for screen readers', () => {
    ui();
    const img = screen.getByRole('img');
    expect(img.getAttribute('aria-label')).toMatch(/^Circle of fifths\. C: No sharps or flats; G: 1 sharp; D: 2 sharps; .*F♯: 6 sharps; D♭: 5 flats; .*F: 1 flat\.$/);
    expect([...img.querySelectorAll('g')].map((g) => g.getAttribute('data-key'))).toEqual(['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F']);
    expect(img.querySelector('[data-key=Ab]')!.textContent).toBe('A♭4♭');
  });
  it('highlights one key; names follow the notation setting', () => {
    setNotation('fixed-do');
    ui('Eb');
    const img = screen.getByRole('img');
    expect(img.querySelector('[data-key=Eb] circle')!.getAttribute('class')).toContain('fill-accent');
    expect(img.querySelectorAll('.fill-accent')).toHaveLength(1);
    expect(img.querySelector('[data-key=Eb]')!.textContent).toBe('mi♭3♭');
  });
});
