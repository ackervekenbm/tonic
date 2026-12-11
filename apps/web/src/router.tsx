// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans } from '@lingui/react/macro';
import { createRootRoute, createRoute, createRouter, Outlet, type ErrorComponentProps } from '@tanstack/react-router';
import { Shell } from './components/Shell';

function RouteError({ reset }: ErrorComponentProps) {
  return (
    <div role="alert" className="grid min-h-[50dvh] place-content-center gap-4 text-center">
      <p className="text-xl font-semibold">
        <Trans>Something went wrong on this screen.</Trans>
      </p>
      <button type="button" onClick={reset} className="justify-self-center rounded-full bg-raised px-5 py-2.5 font-medium ring-1 ring-line hover:bg-line">
        <Trans>Try again</Trans>
      </button>
    </div>
  );
}

const rootRoute = createRootRoute({ component: Outlet });

const loginRoute = createRoute({ getParentRoute: () => rootRoute, path: '/login' }).lazy(() =>
  import('./routes/login').then((m) => m.Route),
);
const setPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/set-password',
  validateSearch: (search: Record<string, unknown>) => ({ token: typeof search.token === 'string' ? search.token : '' }),
}).lazy(() => import('./routes/setpassword').then((m) => m.Route));
const appRoute = createRoute({ getParentRoute: () => rootRoute, id: '_app', component: Shell });
const child = { getParentRoute: () => appRoute };
const todayRoute = createRoute({ ...child, path: '/' }).lazy(() => import('./routes/today').then((m) => m.Route));
const learnRoute = createRoute({ ...child, path: '/learn' }).lazy(() => import('./routes/learn').then((m) => m.Route));
const lessonRoute = createRoute({ ...child, path: '/learn/$lessonId' }).lazy(() =>
  import('./routes/lesson').then((m) => m.Route),
);
const practiceRoute = createRoute({ ...child, path: '/practice/$lessonId' }).lazy(() =>
  import('./routes/practice').then((m) => m.Route),
);
const checkRoute = createRoute({ ...child, path: '/test/$lessonId' }).lazy(() => import('./routes/check').then((m) => m.Route));
const sessionRoute = createRoute({ ...child, path: '/session' }).lazy(() => import('./routes/session').then((m) => m.Route));
const testOutRoute = createRoute({ ...child, path: '/test-out/$courseId' }).lazy(() => import('./routes/testout').then((m) => m.Route));
const songLabRoute = createRoute({ ...child, path: '/song-lab' }).lazy(() => import('./routes/songlab').then((m) => m.Route));
const songRoute = createRoute({ ...child, path: '/song-lab/$fingerprint' }).lazy(() => import('./routes/song').then((m) => m.Route));
const profileRoute = createRoute({ ...child, path: '/profile' }).lazy(() => import('./routes/profile').then((m) => m.Route));
const settingsRoute = createRoute({ ...child, path: '/profile/settings' }).lazy(() => import('./routes/settings').then((m) => m.Route));

// Dev only: the dynamic import sits behind a constant-false branch in production, so the page is tree-shaken out.
const devRoutes = import.meta.env.DEV
  ? [createRoute({ getParentRoute: () => rootRoute, path: '/dev/widgets' }).lazy(() => import('./routes/devwidgets').then((m) => m.Route))]
  : [];

const routeTree = rootRoute.addChildren([
  loginRoute,
  setPasswordRoute,
  ...devRoutes,
  appRoute.addChildren([todayRoute, learnRoute, lessonRoute, practiceRoute, checkRoute, sessionRoute, testOutRoute, songLabRoute, songRoute, profileRoute, settingsRoute]),
]);

export const createAppRouter = () =>
  createRouter({ routeTree, defaultErrorComponent: RouteError, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
