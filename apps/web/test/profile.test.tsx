// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { I18nProvider } from '@lingui/react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AttemptRecord } from '@tonic/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const log = vi.hoisted(() => ({ attempts: [] as unknown[], aside: 0, all: async () => log.attempts, setAsideCount: async () => log.aside, subscribe: () => () => {} }));
const pk = vi.hoisted(() => ({ listUserPasskeys: vi.fn(), addPasskey: vi.fn(), deletePasskey: vi.fn(), changePassword: vi.fn(), signOut: vi.fn(), navigate: vi.fn() }));
vi.mock('../src/lib/auth', async (orig) => ({
  ...(await orig<object>()),
  authClient: {
    passkey: { listUserPasskeys: pk.listUserPasskeys, addPasskey: pk.addPasskey, deletePasskey: pk.deletePasskey },
    changePassword: pk.changePassword,
  },
  signOut: pk.signOut,
  useSession: () => ({ data: { user: { id: 'u1', email: 'a@b.c' } } }),
}));
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log, useFirstPull: () => true }));
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<object>()), useNavigate: () => pk.navigate }));

import { i18n } from '../src/i18n';
import { content } from '../src/practice/usePracticeSession';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { Route } from '../src/routes/profile';
import { About, Route as SettingsRoute } from '../src/routes/settings';
import { getTheme } from '../src/lib/theme';
import { clearTapOffset, setTapOffset } from '../src/lib/tapOffset';

const skill = content.skills[0]!.id;
const now = new Date();
const attempt = (i: number, correct: boolean): AttemptRecord =>
  ({ id: `a${i}`, skillIds: [skill], templateId: 't', key: 'C:major', timbre: 'piano', correct, selfGrade: null, clientTs: now.toISOString() }) as unknown as AttemptRecord;

// Profile, or with `path` its Settings page, in a router (both link to each other).
const show = async (attempts: AttemptRecord[], path = '/profile') => {
  log.attempts = attempts;
  const root = createRootRoute();
  const page = (p: string, c: unknown) => createRoute({ getParentRoute: () => root, path: p, component: c as never });
  const router = createRouter({
    routeTree: root.addChildren([page('/profile', Route.options.component), page('/profile/settings', SettingsRoute.options.component)]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router as never} />
    </I18nProvider>,
  );
  await act(async () => {});
};

beforeEach(() => {
  for (const f of Object.values(pk)) f.mockReset();
  pk.listUserPasskeys.mockResolvedValue({ data: [], error: null });
});
afterEach(() => vi.unstubAllGlobals());

describe('profile progress', () => {
  it('shows one line before any practice', async () => {
    await show([]);
    expect(await screen.findByText("Your progress shows up here once you've practised.")).toBeInTheDocument();
  });

  it('says how many answers could not be uploaded', async () => {
    log.aside = 2;
    await show([]);
    expect(await screen.findByText("2 answers couldn't be uploaded")).toBeInTheDocument();
    log.aside = 0;
  });

  it("lists each course's lessons as on Learn, folded: ring and status, no skill rings", async () => {
    const first = content.lessons.find((l) => l.id === 'nk-keyboard')!;
    const tagged = Array.from({ length: 10 }, (_, i) => ({ ...attempt(i, i < 8), templateId: first.exercises[0]!, params: { run: 'p1', runKind: 'practice', lesson: first.id, runSize: 10 } }));
    await show(tagged as AttemptRecord[]);
    const group = await screen.findByRole('button', { name: /^Notes & keyboard/ });
    expect(group).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('link', { name: first.title, hidden: true })).not.toBeVisible();
    await userEvent.click(group);
    const card = screen.getByRole('link', { name: first.title }).closest('li')!;
    expect(card).toHaveTextContent('Practising · 8 of your last 10 right');
    expect(screen.getByRole('link', { name: first.title })).toHaveAttribute('href', `/learn/${first.id}`);
    expect(screen.queryByText(/right recently/)).toBeNull();
    expect(screen.queryByText('Find home in a song')).toBeNull();
    expect(screen.getByTitle(/: 10 answers$/)).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText(/^Week of /)).toBeInTheDocument();
  });

  it('reads "1 answer", hides future days, and shows a new learner 4 weeks summed up in one line', async () => {
    await show([attempt(0, true)]);
    expect(await screen.findByTitle(/: 1 answer$/)).toBeInTheDocument();
    const cells = screen.getAllByTitle(/: (no answers|\d+ answers?)$/).length;
    const future = (7 - ((new Date().getDay() + 6) % 7) - 1);
    expect(cells).toBe(28 - future);
    expect(screen.getByRole('img', { name: 'Practice days' })).toHaveAccessibleDescription('Practised on 1 day in the last 4 weeks.');
  });

  it('grows the calendar to 12 weeks at most', async () => {
    const old = (days: number, i: number) => ({ ...attempt(i, true), clientTs: new Date(now.getTime() - days * 86_400_000).toISOString() });
    await show([old(200, 1), old(30, 2), attempt(0, true)]);
    expect(await screen.findByRole('img', { name: 'Practice days' })).toHaveAccessibleDescription('Practised on 2 days in the last 12 weeks.');
    expect(screen.getAllByTitle(/: (no answers|\d+ answers?)$/).length).toBe(84 - (7 - ((new Date().getDay() + 6) % 7) - 1));
  });
});

describe('profile audio', () => {
  afterEach(clearTapOffset);

  it('Calibrate taps opens the calibration, with no sound pill anywhere; once calibrated it says so, never the ms', async () => {
    await show([], '/profile/settings');
    expect(await screen.findByText('Taps not calibrated yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Calibrate taps' }));
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument(); // Start unlocks audio itself
    expect(screen.queryByRole('button', { name: 'Tap to enable sound' })).toBeNull();
    cleanup();
    setTapOffset(180);
    await show([], '/profile/settings');
    expect(await screen.findByText('Calibrated for this device')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recalibrate' })).toBeInTheDocument();
    expect(screen.queryByText(/180/)).toBeNull();
  });
});

describe('profile and settings', () => {
  afterEach(() => void (document.title = 'Tonic'));

  it('Profile links to Settings, a page of its own with its own title; Account stays on Profile', async () => {
    await show([]);
    expect(document.title).toBe('Profile · Tonic');
    expect(screen.queryByRole('radio', { name: 'Light' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Passkeys' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: /^Settings/ }));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(document.title).toBe('Settings · Tonic');
    expect(screen.getByRole('radio', { name: 'Light' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^Letters/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Passkeys' })).toBeNull();
    await userEvent.click(screen.getByRole('link', { name: 'Profile' }));
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
  });
});

describe('profile theme', () => {
  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it('applies the chosen theme and System removes it', async () => {
    await show([], '/profile/settings');
    await userEvent.click(await screen.findByRole('radio', { name: 'Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(getTheme()).toBe('light');
    cleanup();
    await show([], '/profile/settings');
    expect(await screen.findByRole('radio', { name: 'Light' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'System' }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(getTheme()).toBe('system');
  });
});

describe('profile change password', () => {
  const change = async (current: string, next: string) => {
    await userEvent.type(await screen.findByLabelText('Current password'), current);
    await userEvent.type(screen.getByLabelText('New password'), next);
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
  };

  it('changes the password, signs out other devices and clears the form', async () => {
    pk.changePassword.mockResolvedValue({ data: {}, error: null });
    await show([]);
    expect(screen.getByLabelText('New password')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByLabelText('New password')).toHaveAttribute('minlength', '12');
    await change('my old password', 'my new password!');
    expect(pk.changePassword).toHaveBeenCalledWith({ currentPassword: 'my old password', newPassword: 'my new password!', revokeOtherSessions: true });
    expect(await screen.findByText('Password changed. Your other devices are signed out.')).not.toHaveClass('text-danger');
    expect(screen.getByLabelText('Current password')).toHaveValue('');
  });

  it('says when the current password is wrong', async () => {
    pk.changePassword.mockResolvedValue({ data: null, error: { status: 400, code: 'INVALID_PASSWORD' } });
    await show([]);
    await change('not my password', 'my new password!');
    expect(await screen.findByText('Your current password is incorrect.')).toHaveClass('text-danger');
    expect(screen.getByLabelText('New password')).toHaveValue('my new password!');
  });
});

describe('profile passkeys', () => {
  beforeEach(() => vi.stubGlobal('PublicKeyCredential', function PublicKeyCredential() {}));
  const created = '2026-11-03T10:00:00.000Z';
  const add = async () => userEvent.click(await screen.findByRole('button', { name: 'Add a passkey' }));

  it('lists passkeys by name, or "Passkey", with the date added', async () => {
    pk.listUserPasskeys.mockResolvedValue({ data: [{ id: 'p1', name: 'MacBook', createdAt: created }, { id: 'p2', name: null, createdAt: created }], error: null });
    await show([]);
    expect(await screen.findByText('MacBook')).toBeInTheDocument();
    expect(screen.getByText('Passkey')).toBeInTheDocument();
    const day = new Intl.DateTimeFormat(i18n.locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(created));
    expect(screen.getAllByText(`Added ${day}`)).toHaveLength(2);
  });

  it('adds a passkey and refreshes the list', async () => {
    pk.addPasskey.mockResolvedValue({ data: { id: 'p1' }, error: null });
    await show([]);
    await waitFor(() => expect(pk.listUserPasskeys).toHaveBeenCalledTimes(1));
    pk.listUserPasskeys.mockResolvedValue({ data: [{ id: 'p1', name: null, createdAt: created }], error: null });
    await add();
    expect(pk.addPasskey).toHaveBeenCalled();
    expect(await screen.findByText('Passkey')).toBeInTheDocument();
  });

  it('asks to sign in again when the session is too old', async () => {
    pk.addPasskey.mockResolvedValue({ data: null, error: { status: 403, code: 'SESSION_NOT_FRESH', message: 'Session is not fresh' } });
    pk.signOut.mockResolvedValue(undefined);
    await show([]);
    await add();
    expect(await screen.findByText('To add a passkey, sign in again with your password first.')).toBeInTheDocument();
    const signOuts = screen.getAllByRole('button', { name: 'Sign out' });
    await userEvent.click(signOuts[0]!);
    expect(pk.signOut).toHaveBeenCalled();
    expect(pk.navigate).toHaveBeenCalledWith({ to: '/login', replace: true });
  });

  it('says quietly that nothing was added when the prompt is cancelled', async () => {
    pk.addPasskey.mockResolvedValue({ data: null, error: { status: 400, code: 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY', message: 'not allowed' } });
    await show([]);
    await add();
    expect(await screen.findByText('Passkey not added.')).not.toHaveClass('text-danger');
  });

  it('disables Add a passkey while the prompt is open', async () => {
    let finish!: (v: unknown) => void;
    pk.addPasskey.mockReturnValue(new Promise((r) => (finish = r)));
    await show([]);
    await add();
    expect(screen.getByRole('button', { name: 'Add a passkey' })).toBeDisabled();
    finish({ data: { id: 'p1' }, error: null });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add a passkey' })).toBeEnabled());
  });

  const offline = "Can't reach Tonic right now. Check your connection and try again.";

  it('says so when adding a passkey cannot reach the server', async () => {
    pk.addPasskey.mockRejectedValue(new TypeError('Failed to fetch'));
    await show([]);
    await add();
    expect(await screen.findByText(offline)).toHaveClass('text-danger');
    expect(screen.getByRole('button', { name: 'Add a passkey' })).toBeEnabled();
  });

  it('says so when removing a passkey cannot reach the server', async () => {
    vi.stubGlobal('confirm', () => true);
    pk.listUserPasskeys.mockResolvedValue({ data: [{ id: 'p1', name: 'MacBook', createdAt: created }], error: null });
    pk.deletePasskey.mockRejectedValue(new TypeError('Failed to fetch'));
    await show([]);
    await userEvent.click(await screen.findByRole('button', { name: /^Remove MacBook/ }));
    expect(await screen.findByText(offline)).toHaveClass('text-danger');
  });

  it('says so when the passkey list cannot be loaded', async () => {
    pk.listUserPasskeys.mockResolvedValue({ data: null, error: { status: 500 } });
    await show([]);
    expect(await screen.findByText("Couldn't load your passkeys.")).toBeInTheDocument();
  });

  it('removes a passkey after confirming, even the last one', async () => {
    pk.listUserPasskeys.mockResolvedValue({ data: [{ id: 'p1', name: 'MacBook', createdAt: created }], error: null });
    pk.deletePasskey.mockResolvedValue({ data: { status: true }, error: null });
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    await show([]);
    const remove = await screen.findByRole('button', { name: /^Remove MacBook/ });
    await userEvent.click(remove);
    expect(confirm).toHaveBeenCalled();
    expect(pk.deletePasskey).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    pk.listUserPasskeys.mockResolvedValue({ data: [], error: null });
    await userEvent.click(remove);
    expect(pk.deletePasskey).toHaveBeenCalledWith({ id: 'p1' });
    await waitFor(() => expect(screen.queryByText('MacBook')).toBeNull());
  });
});

describe('profile sign-out', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('signs out and goes to the login screen', async () => {
    pk.signOut.mockResolvedValue(undefined);
    await show([]);
    const signOuts = await screen.findAllByRole('button', { name: 'Sign out' });
    await userEvent.click(signOuts.at(-1)!);
    expect(pk.signOut).toHaveBeenCalled();
    await waitFor(() => expect(pk.navigate).toHaveBeenCalledWith({ to: '/login', replace: true }));
  });
});

describe('About', () => {
  const about = (props: { sha?: string; time?: string }) =>
    render(
      <I18nProvider i18n={i18n}>
        <About {...props} />
      </I18nProvider>,
    );
  it('links the build to its commit, with its date', () => {
    about({ sha: '0123456789abcdef', time: '2026-12-24T12:00:00Z' });
    expect(screen.getByRole('link', { name: '0123456' })).toHaveAttribute('href', 'https://github.com/ackervekenbm/tonic/commit/0123456789abcdef');
    expect(screen.getByText(/2026/)).toBeInTheDocument();
  });
  it('says so for a local build', () => {
    about({ sha: 'dev', time: '' });
    expect(screen.getByText('Development build')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Report an issue' })).toHaveAttribute('href', 'https://github.com/ackervekenbm/tonic/issues/new?template=bug.yml&version=dev');
  });
});
