import { Trans } from '@lingui/react/macro';
import { createRootRouteWithContext, createRoute, createRouter, Outlet, type ErrorComponentProps } from '@tanstack/react-router';
import { Shell } from './components/Shell';
import type { AttemptLog } from './sync/outbox';

export type RouterContext = { log: AttemptLog };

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

const rootRoute = createRootRouteWithContext<RouterContext>()({ component: Outlet });

const loginRoute = createRoute({ getParentRoute: () => rootRoute, path: '/login' }).lazy(() =>
  import('./routes/login').then((m) => m.Route),
);
const appRoute = createRoute({ getParentRoute: () => rootRoute, id: '_app', component: Shell });
const child = { getParentRoute: () => appRoute };
const todayRoute = createRoute({ ...child, path: '/' }).lazy(() => import('./routes/today').then((m) => m.Route));
const learnRoute = createRoute({ ...child, path: '/learn' }).lazy(() => import('./routes/learn').then((m) => m.Route));
const lessonRoute = createRoute({ ...child, path: '/learn/$lessonId' }).lazy(() =>
  import('./routes/learn').then((m) => m.LessonRoute),
);
const practiceRoute = createRoute({ ...child, path: '/practice/$lessonId' }).lazy(() =>
  import('./routes/learn').then((m) => m.PracticeRoute),
);
const songLabRoute = createRoute({ ...child, path: '/song-lab' }).lazy(() => import('./routes/songlab').then((m) => m.Route));
const profileRoute = createRoute({ ...child, path: '/profile' }).lazy(() => import('./routes/profile').then((m) => m.Route));

const routeTree = rootRoute.addChildren([
  loginRoute,
  appRoute.addChildren([todayRoute, learnRoute, lessonRoute, practiceRoute, songLabRoute, profileRoute]),
]);

export const createAppRouter = (context: RouterContext) =>
  createRouter({ routeTree, context, defaultErrorComponent: RouteError, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
