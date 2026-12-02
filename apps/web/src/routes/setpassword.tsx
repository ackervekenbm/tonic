// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, getRouteApi } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { Wordmark } from '../components/Shell';
import { authClient } from '../lib/auth';
import { useTitle } from '../lib/title';
import { field } from './login';

const button =
  'h-12 rounded-full bg-accent font-semibold text-on-accent transition-[transform,opacity] duration-[var(--dur-fast)] active:scale-[0.98] disabled:opacity-60';

/** The link from `create-user` or `reset-password`: Better Auth's reset token, good once. */
export function SetPasswordForm({ token }: { token: string }) {
  const { t } = useLingui();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const hint = useId();
  const expired = t`This link has expired or was already used. Ask for a new one.`;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await authClient.resetPassword({ token, newPassword: String(new FormData(e.currentTarget).get('password')) });
      if (!res.error) return setDone(true);
      const { code } = res.error;
      setError(
        code === 'INVALID_TOKEN' || code === 'USER_NOT_FOUND'
          ? expired
          : code === 'PASSWORD_TOO_SHORT'
            ? t`Use at least 12 characters.`
            : t`Couldn't set your password. Try again.`,
      );
    } catch {
      setError(t`Can't reach Tonic right now. Check your connection and try again.`);
    } finally {
      setBusy(false);
    }
  }

  if (!token) return <p>{expired}</p>;
  if (done)
    return (
      <div className="grid gap-6">
        <p role="status">
          <Trans>Your password is set.</Trans>
        </p>
        {/* A full load, so the sign-in page starts from a clean session check. */}
        <a href="/login" className={`${button} grid place-items-center`}>
          <Trans>Sign in</Trans>
        </a>
      </div>
    );
  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-2 text-sm">
        <label className="grid gap-2 font-medium">
          <Trans>New password</Trans>
          <input name="password" type="password" autoComplete="new-password" minLength={12} required aria-describedby={hint} className={field} />
        </label>
        <p id={hint} className="text-muted">
          <Trans>At least 12 characters.</Trans>
        </p>
      </div>
      <p role="alert" className="min-h-6 text-sm text-danger">
        {error}
      </p>
      <button type="submit" disabled={busy} className={button}>
        {busy ? <Trans>Setting password…</Trans> : <Trans>Set password</Trans>}
      </button>
    </form>
  );
}

const route = getRouteApi('/set-password');

function SetPasswordPage() {
  const { t } = useLingui();
  useTitle(t`Set your password`);
  const { token } = route.useSearch();
  return (
    <main className="grid min-h-dvh place-items-center px-5 pt-[var(--safe-top)] pb-[var(--safe-bottom)]">
      <div className="w-full max-w-sm">
        <Wordmark />
        <h1 className="mt-12 mb-8 text-4xl leading-tight font-semibold tracking-tight text-balance">
          <Trans>Set your password</Trans>
        </h1>
        <SetPasswordForm token={token} />
      </div>
    </main>
  );
}

export const Route = createLazyRoute('/set-password')({ component: SetPasswordPage });
