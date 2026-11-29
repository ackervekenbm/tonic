// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import type React from 'react';
import { render, screen } from '@testing-library/react';
import { I18nProvider } from '@lingui/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/audio', () => ({
  audio: { playNow: vi.fn(), play: () => ({ stop: vi.fn() }), stopAll: vi.fn() },
  useAudioState: () => 'ready',
}));

import { i18n } from '../src/i18n';
import { Route } from '../src/routes/devwidgets';

describe('/dev/widgets', () => {
  it('renders every widget section', () => {
    const Page = (Route as unknown as { options: { component: React.FC } }).options.component;
    render(
      <I18nProvider i18n={i18n}>
        <Page />
      </I18nProvider>,
    );
    expect(screen.getByText('AnswerPad')).toBeInTheDocument();
    expect(screen.getByText('PracticeCalendar')).toBeInTheDocument();
    expect(screen.getAllByRole('slider', { name: 'Waveform' })).toHaveLength(3);
    expect(screen.getByRole('slider', { name: 'Loop start' })).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText('note-name, wrong answer')).toBeInTheDocument();
    expect(screen.getByText('key-signature, wrong answer')).toBeInTheDocument();
    expect(screen.getByText('triad-quality, wrong answer')).toBeInTheDocument();
    expect(screen.getByText('progression-id, wrong answer')).toBeInTheDocument();
    expect(screen.getByText('modulation, wrong answer')).toBeInTheDocument();
    expect(screen.getByText('chord-id, warm-up with IV selected')).toBeInTheDocument();
    expect(screen.getByText('hum, revealed')).toBeInTheDocument();
    expect(screen.getByText('dictation, checked with mistakes')).toBeInTheDocument();
    expect(screen.getByText('tap-beat, answering')).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: /^Circle of fifths/ })).toHaveLength(2);
  });
});
