import { I18nProvider } from '@lingui/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AttemptRecord } from '@tonic/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

const log = vi.hoisted(() => ({ attempts: [] as unknown[], all: async () => log.attempts, subscribe: () => () => {} }));
vi.mock('../src/lib/auth', () => ({ authClient: {}, useSession: () => ({ data: { user: { id: 'u1', email: 'a@b.c' } } }) }));
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log, useFirstPull: () => true }));
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<object>()), useNavigate: () => vi.fn() }));

import { i18n } from '../src/i18n';
import { content } from '../src/practice/usePracticeSession';
import { Route } from '../src/routes/profile';
import { getTheme } from '../src/lib/theme';

const Profile = Route.options.component as () => React.ReactElement;
const skill = content.skills[0]!.id;
const now = new Date();
const attempt = (i: number, correct: boolean): AttemptRecord =>
  ({ id: `a${i}`, skillIds: [skill], templateId: 't', key: 'C:major', timbre: 'piano', correct, selfGrade: null, clientTs: now.toISOString() }) as unknown as AttemptRecord;

const show = (attempts: AttemptRecord[]) => {
  log.attempts = attempts;
  render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <Profile />
      </QueryClientProvider>
    </I18nProvider>,
  );
};

afterEach(() => vi.unstubAllGlobals());

describe('profile progress', () => {
  it('shows one line before any practice', async () => {
    show([]);
    expect(await screen.findByText("Your progress shows up here once you've practised.")).toBeInTheDocument();
  });

  it('lists every skill, labels the calendar day and writes the weekly accuracy', async () => {
    show(Array.from({ length: 14 }, (_, i) => attempt(i, i < 8)));
    for (const s of content.skills) expect(await screen.findByText(s.title)).toBeInTheDocument();
    expect(screen.getAllByText(/^\d+ of \d+ skills mastered|% right recently/).length).toBeGreaterThan(0);
    expect(screen.getByText(/: 14 answers$/)).toBeInTheDocument();
    expect(screen.getByText('57%')).toBeInTheDocument();
    expect(screen.getByText(/^Week of /)).toBeInTheDocument();
  });

  it('reads "1 answer" and hides future days of the current week', async () => {
    show([attempt(0, true)]);
    expect(await screen.findByText(/: 1 answer$/)).toBeInTheDocument();
    const cells = screen.getAllByText(/: (no answers|\d+ answers?)$/).length;
    const future = (7 - ((new Date().getDay() + 6) % 7) - 1);
    expect(cells).toBe(84 - future);
  });
});

describe('profile theme', () => {
  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it('applies the chosen theme and System removes it', async () => {
    show([]);
    await userEvent.click(await screen.findByRole('radio', { name: 'Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(getTheme()).toBe('light');
    cleanup();
    show([]);
    expect(await screen.findByRole('radio', { name: 'Light' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'System' }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(getTheme()).toBe('system');
  });
});
