// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { AnchorPicker } from '../components/AnchorPicker';
import { TapCalibration } from '../components/TapCalibration';
import { useSession } from '../lib/auth';
import { getNotation, setNotation, type Notation } from '../lib/notation';
import { useTapOffset } from '../lib/tapOffset';
import { getStyle, getTheme, setStyle, setTheme, STYLES, type StyleId, type Theme } from '../lib/theme';
import { useTitle } from '../lib/title';

export const Section = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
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

function ThemeSetting() {
  const { t } = useLingui();
  const [value, setValue] = useState(getTheme);
  const options: { id: Theme; label: string }[] = [
    { id: 'system', label: t`System` },
    { id: 'light', label: t`Light` },
    { id: 'dark', label: t`Dark` },
  ];
  return (
    <fieldset>
      <legend className="mb-3 font-medium">
        <Trans>Appearance</Trans>
      </legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map((o) => (
          <label
            key={o.id}
            className="flex cursor-pointer flex-col gap-1 rounded-xl p-4 ring-1 ring-field-line transition-shadow duration-[var(--dur-fast)] has-[:checked]:ring-2 has-[:checked]:ring-ring has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
          >
            <input
              type="radio"
              name="theme"
              value={o.id}
              checked={value === o.id}
              onChange={() => {
                setTheme(o.id);
                setValue(o.id);
              }}
              className="sr-only"
            />
            <span className="font-medium">{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function StyleSetting() {
  const { t } = useLingui();
  const [value, setValue] = useState(getStyle);
  const labels: Record<StyleId, string> = { lime: t`Lime`, vinyl: t`Vinyl`, midnight: t`Midnight` };
  return (
    <fieldset>
      <legend className="mb-3 font-medium">
        <Trans>Style</Trans>
      </legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {STYLES.map((s) => (
          <label
            key={s.id}
            className="flex cursor-pointer flex-wrap items-center gap-3 rounded-xl p-4 ring-1 ring-field-line transition-shadow duration-[var(--dur-fast)] has-[:checked]:ring-2 has-[:checked]:ring-ring has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
          >
            <input
              type="radio"
              name="style"
              value={s.id}
              checked={value === s.id}
              onChange={() => {
                setStyle(s.id);
                setValue(s.id);
              }}
              className="sr-only"
            />
            <span
              aria-hidden
              className="swatch"
              style={{ '--light': s.ground[0], '--dark': s.ground[1], '--on-light': s.accent[0], '--on-dark': s.accent[1] } as CSSProperties}
            />
            <span className="font-medium">{labels[s.id]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function AudioSetting() {
  const offset = useTapOffset();
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-3">
      <h3 className="font-medium">
        <Trans>Audio</Trans>
      </h3>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-muted">{offset === null ? <Trans>Taps not calibrated yet</Trans> : <Trans>Calibrated for this device</Trans>}</span>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="h-11 rounded-full bg-raised px-5 font-medium ring-1 ring-line focus-visible:outline-2 focus-visible:outline-ring"
        >
          {offset === null ? <Trans>Calibrate taps</Trans> : <Trans>Recalibrate</Trans>}
        </button>
      </div>
      {open && <TapCalibration />}
    </div>
  );
}

const Ext = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">
    {children}
  </a>
);

/** The build, and where to find the source, report a problem and who made it. */
export function About({ sha = __BUILD_SHA__, time = __BUILD_TIME__ }: { sha?: string; time?: string }) {
  const gh = `https://github.com/${__REPO__}`;
  const owner = __REPO__.split('/')[0]!;
  const built = time && new Date(time).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <dl className="grid items-center min-[20rem]:grid-cols-[max-content_1fr] [&_a]:wrap-anywhere gap-x-6 [&>dd]:flex [&>dd]:min-h-11 [&>dd]:flex-wrap [&>dd]:items-center [&>dt]:text-muted">
      <dt>
        <Trans>Build</Trans>
      </dt>
      <dd>
        {sha === 'dev' ? (
          <Trans>Development build</Trans>
        ) : (
          <>
            <Ext href={`${gh}/commit/${sha}`}>{sha.slice(0, 7)}</Ext>
            {built && <span className="whitespace-pre"> · {built}</span>}
          </>
        )}
      </dd>
      <dt>
        <Trans>Source</Trans>
      </dt>
      <dd>
        <Ext href={gh}>{__REPO__}</Ext>
      </dd>
      <dt>
        <Trans>Feedback</Trans>
      </dt>
      <dd>
        <Ext href={`${gh}/issues`}>
          <Trans>Report an issue</Trans>
        </Ext>
      </dd>
      <dt>
        <Trans>Made by</Trans>
      </dt>
      <dd>
        <Ext href={`https://github.com/${owner}`}>{owner}</Ext>
      </dd>
      <dt>
        <Trans>Licence</Trans>
      </dt>
      <dd>
        <Trans>All rights reserved</Trans>
      </dd>
    </dl>
  );
}

/** This device's settings, apart from progress and the account on Profile. */
function Settings() {
  const { t } = useLingui();
  useTitle(t`Settings`);
  const { data } = useSession();
  return (
    <div className="pt-6 lg:pt-0">
      <Link to="/profile" className="-ml-1 inline-flex h-11 items-center gap-2 px-1 text-sm text-muted hover:text-fg">
        <ArrowLeft aria-hidden className="size-4" />
        <Trans>Profile</Trans>
      </Link>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">
        <Trans>Settings</Trans>
      </h1>
      <Section title={<Trans>On this device</Trans>}>
        <NotationSetting />
        <div className="mt-6">
          <ThemeSetting />
        </div>
        <div className="mt-6">
          <StyleSetting />
        </div>
        <div className="mt-6">
          <AnchorPicker userId={data?.user.id ?? ''} />
        </div>
        <div className="mt-6">
          <AudioSetting />
        </div>
      </Section>
      <Section title={<Trans>About</Trans>}>
        <About />
      </Section>
    </div>
  );
}

export const Route = createLazyRoute('/_app/profile/settings')({ component: Settings });
