// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { Link, Navigate, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { CloudOff } from 'lucide-react';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { forgetLastUser, useSession } from '../lib/auth';
import { openUserLog, type AttemptLog } from '../sync/outbox';
import { UNAUTHORIZED } from '../sync/songs';
import { isDirty, listSongs, SONGS_CHANGED } from '../songs/store';
import { useSync } from '../sync/useSync';
import { TabBar } from './TabBar';

export function Wordmark() {
  return (
    <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
      <img src="/favicon.svg" alt="" className="size-7" />
      Tonic
    </span>
  );
}

const AttemptLogContext = createContext<{ log: AttemptLog; pulled: boolean } | null>(null);

function useUserLog() {
  const ctx = useContext(AttemptLogContext);
  if (!ctx) throw new Error('useAttemptLog outside the signed-in shell');
  return ctx;
}

/** The signed-in user's attempt log. Only available inside the shell, i.e. with a known user. */
export const useAttemptLog = (): AttemptLog => useUserLog().log;

/** Whether the first pull from the server has settled: until then an empty log may only mean a new device. */
export const useFirstPull = (): boolean => useUserLog().pulled;

const blank = <div className="min-h-dvh bg-bg" />;

/** Signed-in layout: header with the profile avatar, primary nav, and background sync. */
export function Shell() {
  const { data, isPending, error, refetch } = useSession();
  if (isPending) return blank;
  if (data) return <UserLog userId={data.user.id} email={data.user.email} />;
  if (!error) return <Navigate to="/login" replace />;
  return (
    <Failed onRetry={() => void refetch()}>
      <Trans>Can't reach Tonic right now.</Trans>
    </Failed>
  );
}

function Failed({ children, onRetry }: { children: ReactNode; onRetry: () => void }) {
  return (
    <div role="alert" className="grid min-h-dvh place-content-center justify-items-center gap-4 px-5 text-center">
      <p className="text-xl font-semibold">{children}</p>
      <button type="button" onClick={onRetry} className="rounded-full bg-raised px-5 py-2.5 font-medium ring-1 ring-line hover:bg-line">
        <Trans>Try again</Trans>
      </button>
    </div>
  );
}

// Opens the log for this user only; unmounting (sign-out, user switch) closes it.
function UserLog({ userId, email }: { userId: string; email: string }) {
  const [log, setLog] = useState<AttemptLog | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let current: AttemptLog | null = null;
    let cancelled = false;
    void openUserLog(userId).then(
      (l) => (cancelled ? l.close() : setLog((current = l))),
      // e.g. IndexedDB blocked (private mode, storage disabled) or the open was blocked by another tab.
      (err: unknown) => {
        console.error('attempt log unavailable', err);
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
      current?.close();
      setLog(null);
    };
  }, [userId, tries]);
  if (failed)
    return (
      <Failed
        onRetry={() => {
          setFailed(false);
          setTries((n) => n + 1);
        }}
      >
        <Trans>Couldn't open your practice data on this device.</Trans>
      </Failed>
    );
  if (!log) return blank;
  return <SignedIn userId={userId} email={email} log={log} />;
}

function SignedIn({ userId, email, log }: { userId: string; email: string; log: AttemptLog }) {
  const { refetch } = useSession();
  const navigate = useNavigate();
  // The server rejected the session: refresh it so the client forgets it too, else /login bounces back here.
  const onUnauthorized = () => {
    forgetLastUser();
    void refetch().finally(() => navigate({ to: '/login', replace: true }));
  };
  const { pulled, offline } = useSync({ log, onUnauthorized });
  const rejected = useRef(onUnauthorized);
  rejected.current = onUnauthorized;
  useEffect(() => {
    const on = () => rejected.current();
    window.addEventListener(UNAUTHORIZED, on); // from song sync
    return () => window.removeEventListener(UNAUTHORIZED, on);
  }, []);
  const value = useMemo(() => ({ log, pulled }), [log, pulled]);
  const fullScreen = useLocation({ select: (l) => /^\/(practice|test|test-out)\//.test(l.pathname) });
  return (
    <AttemptLogContext.Provider value={value}>
      {/* The exercise player, tests and test-outs are full-screen: no chrome behind them to tab into or be announced (WCAG 2.4.3, 2.4.11). Their end screens bring the tab bar back (`EndNav`). */}
      {fullScreen ? (
        <main id="main">
          <Outlet />
        </main>
      ) : (
        <Chrome email={email} offline={offline} waiting={offline && <Waiting log={log} userId={userId} />} />
      )}
    </AttemptLogContext.Provider>
  );
}

/** How many answers and song changes wait on this device to sync, while offline: a fact, not an alarm. */
function Waiting({ log, userId }: { log: AttemptLog; userId: string }) {
  const { t } = useLingui();
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    const count = () =>
      void Promise.all([log.unsyncedCount(), listSongs(userId).then((songs) => songs.filter(isDirty).length)]).then(
        ([a, s]) => live && setN(a + s),
        (err: unknown) => console.error('counting unsynced changes failed', err),
      );
    count();
    const off = log.subscribe(count);
    window.addEventListener(SONGS_CHANGED, count);
    return () => {
      live = false;
      off();
      window.removeEventListener(SONGS_CHANGED, count);
    };
  }, [log, userId]);
  return n > 0 ? <span>{t`· ${n} to sync`}</span> : null;
}

function Chrome({ email, offline, waiting }: { email: string; offline: boolean; waiting: ReactNode }) {
  const { t } = useLingui();
  return (
    <div className="flex min-h-dvh flex-col pr-[var(--safe-right)] pl-[var(--safe-left)] lg:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-20 focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-on-accent">
        {t`Skip to content`}
      </a>
      <div className="contents lg:flex lg:min-h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-line">
        <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between bg-bg px-5 pt-[calc(var(--safe-top)+0.75rem)] pb-3 lg:static lg:bg-transparent lg:px-7 lg:pt-7 lg:pb-4">
          <Link to="/" aria-label={t`Tonic, today`}>
            <Wordmark />
          </Link>
          <div className="mr-3 ml-auto lg:mr-0 lg:ml-0 lg:basis-full">
            <span
              className={
                offline ? 'inline-flex h-8 items-center gap-1.5 rounded-full bg-raised px-3 text-sm text-muted ring-1 ring-line lg:mt-3' : undefined
              }
            >
              {offline && <CloudOff aria-hidden className="size-4" />}
              {/* Always mounted and only "Offline", so going offline is announced once; the count changes quietly. */}
              <span role="status">{offline ? t`Offline` : ''}</span>
              {waiting}
            </span>
          </div>
          <Link
            to="/profile"
            aria-label={t`Profile`}
            className="grid size-11 place-items-center rounded-full bg-raised text-sm font-semibold uppercase ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:scale-105 data-[status=active]:ring-2 data-[status=active]:ring-ring lg:hidden"
          >
            {email[0]}
          </Link>
        </header>
        <TabBar />
        <Link
          to="/profile"
          className="mx-4 mt-auto mb-4 hidden items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted transition-colors duration-[var(--dur-fast)] hover:text-fg data-[status=active]:bg-raised data-[status=active]:text-fg lg:flex"
        >
          <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-raised font-semibold text-fg uppercase ring-1 ring-line">
            {email[0]}
          </span>
          <span className="truncate">{email}</span>
        </Link>
      </div>
      <main id="main" className="flex-1 px-5 pb-[calc(var(--tabbar-h)+var(--safe-bottom)+2rem)] lg:px-12 lg:pt-10 lg:pb-12">
        <div className="mx-auto w-full max-w-3xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
