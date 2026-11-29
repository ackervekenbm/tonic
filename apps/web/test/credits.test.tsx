// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { I18nProvider } from '@lingui/react';
import json from '../public/samples/CREDITS.json?raw';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/auth', () => ({ authClient: {}, useSession: () => ({ data: null }) }));

import { i18n } from '../src/i18n';
import { Credits } from '../src/routes/profile';

describe('credits', () => {
  it('renders the piano sample credit with its licence link', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(json)));
    render(
      <I18nProvider i18n={i18n}>
        <QueryClientProvider client={new QueryClient()}>
          <Credits />
        </QueryClientProvider>
      </I18nProvider>,
    );
    expect(await screen.findByRole('link', { name: 'Salamander Grand Piano V3' })).toHaveAttribute(
      'href',
      'https://archive.org/details/SalamanderGrandPianoV3',
    );
    expect(screen.getByText(/Alexander Holm/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'CC-BY 3.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/3.0/');
    vi.unstubAllGlobals();
  });
});
