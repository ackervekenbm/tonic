// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Navigate, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { DegreeBadge } from '../components/DegreeBadge';
import { Wordmark } from '../components/Shell';
import { authClient, clearSignOutPending, passkeyCancelled, signOutSettled, useSession } from '../lib/auth';
import { useTitle } from '../lib/title';

export const field =
  'h-12 w-full rounded-xl bg-surface px-4 text-base text-fg ring-1 ring-field-line transition-shadow duration-[var(--dur-fast)] placeholder:text-muted focus:ring-2 focus:ring-ring focus:outline-none';

export function LoginForm({ onSignedIn }: { onSignedIn: () => void }) {
  const { t } = useLingui();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Why a sign-in failed; `wrong` when the server did answer and said no. */
  const reason = (status: number, wrong: string) =>
    status >= 500 ? t`Can't reach Tonic right now. Check your connection and try again.` : status === 429 ? t`Too many attempts. Wait a minute and try again.` : wrong;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await signOutSettled();
      const res = await authClient.signIn.email({ email: String(form.get('email')), password: String(form.get('password')) });
      if (!res.error) {
        clearSignOutPending();
        return onSignedIn();
      }
      setError(reason(res.error.status, t`That email or password is incorrect.`));
    } catch {
      setError(t`Can't reach Tonic right now. Check your connection and try again.`);
    } finally {
      setBusy(false);
    }
  }

  async function signInWithPasskey() {
    setBusy(true);
    setError(null);
    try {
      await signOutSettled();
      const res = await authClient.signIn.passkey();
      if (!res.error) {
        clearSignOutPending();
        return onSignedIn();
      }
      if (!passkeyCancelled(res.error)) setError(reason(res.error.status, t`That passkey didn't work. Use your password instead.`));
    } catch {
      setError(t`Can't reach Tonic right now. Check your connection and try again.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <label className="grid gap-2 text-sm font-medium">
        <Trans>Email</Trans>
        <input name="email" type="email" autoComplete="email" required className={field} />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        <Trans>Password</Trans>
        <input name="password" type="password" autoComplete="current-password" required className={field} />
      </label>
      <p role="alert" className="min-h-6 text-sm text-danger">
        {error}
      </p>
      <button
        type="submit"
        disabled={busy}
        className="h-12 rounded-full bg-accent font-semibold text-on-accent transition-[transform,opacity] duration-[var(--dur-fast)] active:scale-[0.98] disabled:opacity-60"
      >
        {busy ? <Trans>Signing in…</Trans> : <Trans>Sign in</Trans>}
      </button>
      {'PublicKeyCredential' in window && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void signInWithPasskey()}
          className="h-12 rounded-full font-medium ring-1 ring-line transition-colors duration-[var(--dur-fast)] hover:bg-raised disabled:opacity-60"
        >
          <Trans>Sign in with a passkey</Trans>
        </button>
      )}
    </form>
  );
}

const degrees = [1, 2, 3, 4, 5, 6, 7] as const;

export function LoginPage() {
  const { t } = useLingui();
  useTitle(t`Sign in`);
  const navigate = useNavigate();
  const { data } = useSession();
  if (data) return <Navigate to="/" replace />;
  return (
    <main className="grid min-h-dvh place-items-center px-5 pt-[var(--safe-top)] pb-[var(--safe-bottom)]">
      <div className="w-full max-w-sm">
        <Wordmark />
        <div aria-hidden className="mt-12 flex gap-1.5">
          {degrees.map((d) => (
            <DegreeBadge key={d} degree={d} size="sm" />
          ))}
        </div>
        <h1 className="mt-6 text-4xl leading-tight font-semibold tracking-tight text-balance">
          <Trans>Hear every note for what it is.</Trans>
        </h1>
        <p className="mt-3 mb-10 text-muted">
          <Trans>Sign in to pick up where you left off. Accounts are created by invitation.</Trans>
        </p>
        <LoginForm onSignedIn={() => void navigate({ to: '/', replace: true })} />
      </div>
    </main>
  );
}

export const Route = createLazyRoute('/login')({ component: LoginPage });
