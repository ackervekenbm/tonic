// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { I18nProvider } from '@lingui/react';
import { render, screen } from '@testing-library/react';
import type { MasteryClass } from '@tonic/engine';
import { describe, expect, it } from 'vitest';
import { MasteryChecklist } from '../src/components/MasteryChecklist';
import { i18n } from '../src/i18n';

const m = { trials: 20, accuracy: 1, keys: 6, timbres: 1, days: 1, passed: false, mastered: false };
const rows = (cls: MasteryClass) => {
  render(
    <I18nProvider i18n={i18n}>
      <MasteryChecklist mastery={m} cls={cls} title="X" />
    </I18nProvider>,
  );
  return screen.getAllByRole('listitem').map((li) => li.textContent);
};

describe('MasteryChecklist', () => {
  it('lists keys and instruments for an ear skill, keys alone for a piano one, neither for theory', () => {
    expect(rows('ear').join()).toMatch(/keys.*instruments.*days/);
    document.body.innerHTML = '';
    const piano = rows('piano').join();
    expect(piano).toMatch(/keys/);
    expect(piano).not.toMatch(/instrument/);
    document.body.innerHTML = '';
    expect(rows('theory').join()).not.toMatch(/keys|instrument/);
  });
});
