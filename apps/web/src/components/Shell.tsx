import { useLingui } from '@lingui/react/macro';
import { Link, Navigate, Outlet, useRouteContext } from '@tanstack/react-router';
import { useSession } from '../lib/auth';
import { useSync } from '../sync/useSync';
import { TabBar } from './TabBar';

export function Wordmark() {
  return (
    <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
      <span aria-hidden className="size-2.5 rounded-full bg-accent" />
      Tonic
    </span>
  );
}

/** Signed-in layout: header with the profile avatar, primary nav, and background sync. */
export function Shell() {
  const { data, isPending, error } = useSession();
  // A failed session check (offline) still shows the app: practice works from the device log.
  if (isPending) return <div className="min-h-dvh bg-bg" />;
  if (!data && !error) return <Navigate to="/login" replace />;
  return <SignedIn email={data?.user.email} />;
}

function SignedIn({ email }: { email: string | undefined }) {
  const { t } = useLingui();
  const { log } = useRouteContext({ from: '__root__' });
  useSync({ log });
  return (
    <div className="flex min-h-dvh flex-col pr-[var(--safe-right)] pl-[var(--safe-left)] lg:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-20 focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-on-accent">
        {t`Skip to content`}
      </a>
      <div className="contents lg:flex lg:min-h-dvh lg:flex-col lg:border-r lg:border-line">
        <header className="sticky top-0 z-10 flex items-center justify-between bg-bg/85 px-5 pt-[calc(var(--safe-top)+0.75rem)] pb-3 backdrop-blur-xl lg:static lg:bg-transparent lg:px-7 lg:pt-7 lg:pb-4 lg:backdrop-blur-none">
          <Link to="/" aria-label={t`Tonic, today`}>
            <Wordmark />
          </Link>
          <Link
            to="/profile"
            aria-label={t`Profile`}
            className="grid size-9 place-items-center rounded-full bg-raised text-sm font-semibold uppercase ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:scale-105 data-[status=active]:ring-2 data-[status=active]:ring-accent lg:hidden"
          >
            {email?.[0] ?? '·'}
          </Link>
        </header>
        <TabBar />
        <Link
          to="/profile"
          className="mx-4 mt-auto mb-4 hidden items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted transition-colors duration-[var(--dur-fast)] hover:text-fg data-[status=active]:bg-raised data-[status=active]:text-fg lg:flex"
        >
          <span aria-hidden className="grid size-8 place-items-center rounded-full bg-raised font-semibold text-fg uppercase ring-1 ring-line">
            {email?.[0] ?? '·'}
          </span>
          <span className="truncate">{email ?? t`Profile`}</span>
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
