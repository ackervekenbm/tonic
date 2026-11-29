// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { plural } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createLazyRoute, useNavigate } from '@tanstack/react-router';
import { ChevronDown } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { AnchorPicker } from '../components/AnchorPicker';
import { SoundGate } from '../components/SoundGate';
import { TapCalibration } from '../components/TapCalibration';
import { getTapOffset } from '../lib/tapOffset';
import { PracticeCalendar } from '../components/PracticeCalendar';
import { MasteryRing } from '../components/MasteryRing';
import { authClient, passkeyCancelled, signOut as signOutEverywhere, useSession } from '../lib/auth';
import { useAttemptLog } from '../components/Shell';
import { content } from '../practice/usePracticeSession';
import { weeklyAccuracy } from '../progress/history';
import { SONG_SKILL } from '../songs/songAttempt';
import { isMastered, skillProgress, useMastery } from '../progress/useMastery';
import { getTheme, setTheme, type Theme } from '../lib/theme';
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

function AudioSetting() {
  const [offset, setOffset] = useState(getTapOffset);
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-3">
      <h3 className="font-medium">
        <Trans>Audio</Trans>
      </h3>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="h-11 rounded-full bg-raised px-5 font-medium ring-1 ring-line focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Trans>Calibrate taps</Trans>
        </button>
        <span className="text-muted">
          {offset === null ? <Trans>Not calibrated yet</Trans> : <Trans>{offset} ms</Trans>}
        </span>
      </div>
      {open && (
        <SoundGate size="compact">
          <TapCalibration onDone={setOffset} />
        </SoundGate>
      )}
    </div>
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

const MIN_TRIALS = 5; // as on Learn: fewer answers swing the percentage too much to mean anything

/** A course's practised skills, folded until opened. */
function SkillGroup({ id, title, mastered, children }: { id: string; title: string; mastered: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-line last:border-b-0">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`skills-${id}`}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-11 w-full items-center gap-3 py-2 text-left font-medium focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="flex-1">{title}</span>
          <span className="text-sm font-normal text-muted tabular-nums">
            <Trans>{mastered} mastered</Trans>
          </span>
          <ChevronDown aria-hidden className={`size-5 shrink-0 text-muted transition-transform duration-[var(--dur-fast)] ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      <div id={`skills-${id}`} hidden={!open}>
        {children}
      </div>
    </div>
  );
}

function Progress() {
  const { mastery, attempts, loaded } = useMastery();
  const { i18n, t } = useLingui();
  if (!loaded) return null;
  if (!attempts.length)
    return (
      <p className="text-muted">
        <Trans>Your progress shows up here once you've practised.</Trans>
      </p>
    );
  const tz = new Date().getTimezoneOffset();
  const accuracy = weeklyAccuracy(attempts, tz);
  const week = new Intl.DateTimeFormat(i18n.locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  // Only skills with answers, by course (a skill under its first course); the Song lab's skill has no lesson.
  const placed = new Set<string>();
  const groups = [
    ...content.courses.map((c) => ({
      id: c.id,
      title: c.title,
      skills: [...new Set(c.lessons.flatMap((id) => content.lessons.find((l) => l.id === id)?.skills ?? []))].filter((s) => (placed.has(s) ? false : (placed.add(s), true))),
    })),
    { id: 'song-lab', title: t`Song lab`, skills: [SONG_SKILL].filter((s) => !placed.has(s)) },
  ]
    .map((g) => ({ ...g, skills: g.skills.filter((s) => (mastery.get(s)?.trials ?? 0) > 0) }))
    .filter((g) => g.skills.length);
  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        {groups.map((g) => (
          <SkillGroup key={g.id} id={g.id} title={g.title} mastered={g.skills.filter((s) => isMastered(mastery, s)).length}>
            <ul className="grid gap-3 pt-2 pb-3">
              {g.skills.map((id) => {
                const m = mastery.get(id);
                const done = isMastered(mastery, id);
                return (
                  <li key={id} className="flex items-center gap-4">
                    <div aria-hidden>
                      <MasteryRing mastered={done ? 1 : 0} total={1} progress={skillProgress(m)} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{content.skills.find((s) => s.id === id)?.title ?? id}</p>
                      {m && m.trials >= MIN_TRIALS && (
                        <p className="text-sm text-muted">
                          <Trans>{Math.round(m.accuracy * 100)}% right recently</Trans>
                        </p>
                      )}
                    </div>
                    {done && (
                      <span className="rounded-full px-3 py-1 text-sm font-medium ring-1 ring-line">
                        <Trans>Mastered</Trans>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </SkillGroup>
        ))}
      </div>
      <div>
        <h3 id="practice-days" className="mb-3 font-medium">
          <Trans>Practice days</Trans>
        </h3>
        <PracticeCalendar attempts={attempts} tzOffsetMin={tz} />
      </div>
      {accuracy.length > 0 && (
      <div>
        <h3 className="mb-3 font-medium">
          <Trans>Answers right, by week</Trans>
        </h3>
        <ul className="grid gap-2">
          {accuracy.map((w) => (
            <li key={w.monday} className="flex items-center gap-3 text-sm">
              <span className="w-28 shrink-0 text-muted">{t`Week of ${week.format(w.monday * 86_400_000)}`}</span>
              <span className="h-3 flex-1 rounded-sm bg-line">
                <span className="block h-full rounded-sm bg-accent" style={{ width: `${w.pct}%` }} />
              </span>
              <span className="w-10 shrink-0 text-right font-medium">{w.pct}%</span>
            </li>
          ))}
        </ul>
      </div>
      )}
    </div>
  );
}

type PasskeyRow = { id: string; name?: string | null; createdAt: string | Date };

function Passkeys({ signOut }: { signOut: () => Promise<void> }) {
  const { i18n, t } = useLingui();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'stale' | string | null>(null);
  const [busy, setBusy] = useState(false);
  const { data: passkeys, isError } = useQuery({
    queryKey: ['passkeys'],
    queryFn: async () => {
      const res = await authClient.passkey.listUserPasskeys();
      if (res.error) throw new Error(`passkeys: ${res.error.status}`);
      return res.data as PasskeyRow[];
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['passkeys'] });
  const date = new Intl.DateTimeFormat(i18n.locale, { day: 'numeric', month: 'short', year: 'numeric' });

  async function add() {
    setStatus(null);
    setBusy(true);
    const res = await authClient.passkey.addPasskey().finally(() => setBusy(false));
    if (!res?.error) return refresh();
    const error: { code?: string; status: number } = res.error;
    if (error.code === 'SESSION_NOT_FRESH') return setStatus('stale');
    if (error.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') return setStatus(t`This device already has a passkey for your account.`);
    setStatus(passkeyCancelled(error) ? t`Passkey not added.` : t`Couldn't add the passkey. Try again.`);
  }

  async function remove(id: string) {
    if (!confirm(t`Remove this passkey? You can still sign in with your password.`)) return;
    setStatus(null);
    const res = await authClient.passkey.deletePasskey({ id });
    if (res.error) setStatus(t`Couldn't remove the passkey. Try again.`);
    await refresh();
  }

  return (
    <div>
      <h3 className="font-medium">
        <Trans>Passkeys</Trans>
      </h3>
      <p className="mt-1 text-sm text-muted">
        <Trans>Sign in with your fingerprint, face or device PIN instead of your password. Your password keeps working.</Trans>
      </p>
      {passkeys && passkeys.length > 0 && (
        <ul className="mt-4 grid gap-3">
          {passkeys.map((p) => {
            const name = p.name || t`Passkey`;
            const added = t`Added ${date.format(new Date(p.createdAt))}`;
            return (
              <li key={p.id} className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{name}</p>
                  <p className="text-sm text-muted">{added}</p>
                </div>
                <button
                  type="button"
                  aria-label={t`Remove ${name}, ${added}`}
                  onClick={() => void remove(p.id)}
                  className="h-10 rounded-full px-4 text-sm font-medium text-danger ring-1 ring-line transition-colors duration-[var(--dur-fast)] hover:bg-raised"
                >
                  <Trans>Remove</Trans>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {isError && (
        <p className="mt-4 text-sm">
          <Trans>Couldn't load your passkeys.</Trans>
        </p>
      )}
      {'PublicKeyCredential' in window ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void add()}
          className="mt-4 h-12 rounded-full px-6 font-medium ring-1 disabled:opacity-50 ring-line transition-colors duration-[var(--dur-fast)] hover:bg-raised"
        >
          <Trans>Add a passkey</Trans>
        </button>
      ) : (
        <p className="mt-4 text-sm text-muted">
          <Trans>This browser can't use passkeys.</Trans>
        </p>
      )}
      <div role="status" className="mt-3 text-sm">
        {status === 'stale' ? (
          <p>
            <Trans>To add a passkey, sign in again with your password first.</Trans>{' '}
            <button type="button" onClick={() => void signOut()} className="font-medium underline underline-offset-2">
              <Trans>Sign out</Trans>
            </button>
          </p>
        ) : (
          status
        )}
      </div>
    </div>
  );
}

function SetAside() {
  const log = useAttemptLog();
  const [n, setN] = useState(0);
  useEffect(() => {
    const load = () => void log.setAsideCount().then(setN);
    load();
    return log.subscribe(load);
  }, [log]);
  if (!n) return null;
  return <p className="mt-6 text-muted">{plural(n, { one: "# answer couldn't be uploaded", other: "# answers couldn't be uploaded" })}</p>;
}

function Profile() {
  const { data } = useSession();
  const navigate = useNavigate();
  const signOut = async () => {
    await signOutEverywhere();
    await navigate({ to: '/login', replace: true });
  };
  return (
    <div className="pt-6 lg:pt-0">
      <h1 className="text-4xl font-semibold tracking-tight">
        <Trans>Profile</Trans>
      </h1>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-muted">{data?.user.email}</p>
        <button
          type="button"
          onClick={() => void signOut()}
          className="h-11 rounded-full px-5 font-medium text-danger ring-1 ring-line transition-colors duration-[var(--dur-fast)] hover:bg-raised"
        >
          <Trans>Sign out</Trans>
        </button>
      </div>
      <Section title={<Trans>Progress</Trans>}>
        <Progress />
      </Section>
      <Section title={<Trans>Settings</Trans>}>
        <NotationSetting />
        <div className="mt-6">
          <ThemeSetting />
        </div>
        <div className="mt-6">
          <AnchorPicker userId={data?.user.id ?? ''} />
        </div>
        <div className="mt-6">
          <AudioSetting />
        </div>
      </Section>
      <Section title={<Trans>Account</Trans>}>
        <Passkeys signOut={signOut} />
        <SetAside />
      </Section>
      <Section title={<Trans>Credits</Trans>}>
        <Credits />
      </Section>
    </div>
  );
}

export const Route = createLazyRoute('/_app/profile')({ component: Profile });
