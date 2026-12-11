// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { plural } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createLazyRoute, Link, useNavigate } from '@tanstack/react-router';
import { ChevronDown, ChevronRight, Settings } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { PracticeCalendar } from '../components/PracticeCalendar';
import { MasteryRing } from '../components/MasteryRing';
import { authClient, passkeyCancelled, signOut as signOutEverywhere, useSession } from '../lib/auth';
import { useAttemptLog } from '../components/Shell';
import { field } from './login';
import { Section } from './settings';
import { content } from '../practice/usePracticeSession';
import { weeklyAccuracy } from '../progress/history';
import { SONG_SKILL } from '../songs/songAttempt';
import { isMastered, skillProgress, useProgress } from '../progress/useProgress';
import { useTitle } from '../lib/title';

type Credit = { name: string; author: string; license: string; licenseUrl?: string; source?: string; url?: string };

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
  const { mastery, attempts, loaded } = useProgress();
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

function ChangePassword() {
  const { t } = useLingui();
  const hint = useId();
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setStatus(null);
    try {
      const res = await authClient.changePassword({
        currentPassword: String(data.get('current')),
        newPassword: String(data.get('new')),
        revokeOtherSessions: true,
      });
      if (!res.error) {
        form.reset();
        return setStatus(t`Password changed. Your other devices are signed out.`);
      }
      const { code, status } = res.error as { code?: string; status: number };
      setStatus(
        code === 'INVALID_PASSWORD'
          ? t`Your current password is incorrect.`
          : code === 'PASSWORD_TOO_SHORT'
            ? t`Use at least 12 characters.`
            : status === 429
              ? t`Too many attempts. Wait a minute and try again.`
              : t`Couldn't change your password. Try again.`,
      );
    } catch {
      setStatus(t`Can't reach Tonic right now. Check your connection and try again.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mb-8 grid max-w-sm gap-4">
      <h3 className="font-medium">
        <Trans>Password</Trans>
      </h3>
      <label className="grid gap-2 text-sm font-medium">
        <Trans>Current password</Trans>
        <input name="current" type="password" autoComplete="current-password" required className={field} />
      </label>
      <div className="grid gap-2 text-sm">
        <label className="grid gap-2 font-medium">
          <Trans>New password</Trans>
          <input name="new" type="password" autoComplete="new-password" minLength={12} required aria-describedby={hint} className={field} />
        </label>
        <p id={hint} className="text-muted">
          <Trans>At least 12 characters.</Trans>
        </p>
      </div>
      <button
        type="submit"
        disabled={busy}
        className="h-12 justify-self-start rounded-full px-6 font-medium ring-1 ring-line transition-colors duration-[var(--dur-fast)] hover:bg-raised disabled:opacity-50"
      >
        <Trans>Change password</Trans>
      </button>
      <p role="status" className="text-sm">
        {status}
      </p>
    </form>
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
  const { t } = useLingui();
  useTitle(t`Profile`);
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
      {/* Settings have their own page: this one is about you (progress, account). */}
      <Link
        to="/profile/settings"
        className="mt-6 flex min-h-11 items-center gap-4 rounded-2xl bg-surface p-5 ring-1 ring-line transition-colors duration-[var(--dur-fast)] hover:bg-raised focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Settings aria-hidden className="size-5 shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">
            <Trans>Settings</Trans>
          </span>
          <span className="block text-sm text-muted">
            <Trans>Note names, appearance, your anchor note and tap calibration</Trans>
          </span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
      </Link>
      <Section title={<Trans>Progress</Trans>}>
        <Progress />
      </Section>
      <Section title={<Trans>Account</Trans>}>
        <ChangePassword />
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
