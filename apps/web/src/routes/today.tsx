import { Trans } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';

// Placeholder: Task 10 adds the weekly goal, capabilities and next milestone.
function Today() {
  return (
    <section className="pt-6 lg:pt-0">
      <p className="text-sm font-medium tracking-wide text-muted uppercase">
        <Trans>Today</Trans>
      </p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight text-balance lg:text-5xl">
        <Trans>Ready when you are.</Trans>
      </h1>
      <Link
        to="/learn"
        className="mt-10 inline-flex h-14 items-center rounded-full bg-accent px-8 text-lg font-semibold text-on-accent transition-transform duration-[var(--dur-fast)] active:scale-[0.98]"
      >
        <Trans>Start practice</Trans>
      </Link>
    </section>
  );
}

export const Route = createLazyRoute('/_app/')({ component: Today });
