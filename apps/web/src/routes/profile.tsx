import { Trans, useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { createLazyRoute, useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { authClient, useSession } from '../lib/auth';
import { getNotation, setNotation, type Notation } from '../lib/notation';

type Credit = { name: string; author: string; license: string; licenseUrl?: string; source?: string; url?: string };

const Section = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <section className="mt-10">
    <h2 className="mb-3 text-sm font-medium tracking-wide text-muted uppercase">{title}</h2>
    <div className="rounded-2xl bg-surface p-5 ring-1 ring-line">{children}</div>
  </section>
);

function NotationSetting() {
  const { t } = useLingui();
  const [value, setValue] = useState(getNotation);
  const options: { id: Notation; label: string; sample: string }[] = [
    { id: 'letter', label: t`Letters`, sample: 'C D E F G A B' },
    { id: 'fixed-do', label: t`Fixed do`, sample: 'do re mi fa sol la si' },
  ];
  return (
    <fieldset>
      <legend className="mb-3 font-medium">
        <Trans>Note names</Trans>
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label
            key={o.id}
            className="flex cursor-pointer flex-col gap-1 rounded-xl p-4 ring-1 ring-field-line transition-shadow duration-[var(--dur-fast)] has-[:checked]:ring-2 has-[:checked]:ring-ring has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
          >
            <input
              type="radio"
              name="notation"
              value={o.id}
              checked={value === o.id}
              onChange={() => {
                setNotation(o.id);
                setValue(o.id);
              }}
              className="sr-only"
            />
            <span className="font-medium">{o.label}</span>
            <span className="text-sm text-muted">{o.sample}</span>
          </label>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">
        <Trans>Scale degrees are always shown as numbers.</Trans>
      </p>
    </fieldset>
  );
}

export function Credits() {
  const { data, isError } = useQuery({
    queryKey: ['credits'],
    queryFn: async () => {
      const res = await fetch('/samples/CREDITS.json');
      if (!res.ok) throw new Error(`credits: ${res.status}`);
      return (await res.json()) as Record<string, Credit[]>;
    },
  });
  if (isError) return <Trans>Credits could not be loaded.</Trans>;
  if (!data) return null;
  return (
    <ul className="grid gap-4">
      {Object.values(data)
        .flat()
        .map((c) => (
          <li key={c.name}>
            <p className="font-medium">
              {c.url ?? c.source ? (
                <a href={c.url ?? c.source} className="underline-offset-2 hover:underline">
                  {c.name}
                </a>
              ) : (
                c.name
              )}
            </p>
            <p className="text-sm text-muted">
              {c.author} ·{' '}
              {c.licenseUrl ? (
                <a href={c.licenseUrl} className="underline underline-offset-2 hover:text-fg">
                  {c.license}
                </a>
              ) : (
                c.license
              )}
            </p>
          </li>
        ))}
    </ul>
  );
}

function Profile() {
  const { data } = useSession();
  const navigate = useNavigate();
  return (
    <div className="pt-6 lg:pt-0">
      <h1 className="text-4xl font-semibold tracking-tight">
        <Trans>Profile</Trans>
      </h1>
      <p className="mt-2 text-muted">{data?.user.email}</p>
      <Section title={<Trans>Settings</Trans>}>
        <NotationSetting />
      </Section>
      <Section title={<Trans>Credits</Trans>}>
        <Credits />
      </Section>
      <button
        type="button"
        onClick={async () => {
          // Offline or failing: still leave; the session cookie expires on its own.
          await authClient.signOut().catch((err: unknown) => console.error('sign out failed', err));
          await navigate({ to: '/login', replace: true });
        }}
        className="mt-10 h-12 rounded-full px-6 font-medium text-danger ring-1 ring-line transition-colors duration-[var(--dur-fast)] hover:bg-raised"
      >
        <Trans>Sign out</Trans>
      </button>
    </div>
  );
}

export const Route = createLazyRoute('/_app/profile')({ component: Profile });
