// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { AttemptListResponse } from '@tonic/shared';
import { useEffect, useRef, useState } from 'react';
import { getAttempts, PULL_LIMIT, postAttempts } from '../lib/api';
import { flushOutbox, type AttemptLog, type FlushStatus } from './outbox';

/** Pulls attempts uploaded since the stored cursor (by any device) into the log. */
export async function pullAttempts(log: AttemptLog, f: typeof fetch, userId: string): Promise<FlushStatus> {
  let cursor = await log.getCursor();
  for (;;) {
    let res: Response;
    try {
      res = await getAttempts(f, userId, cursor);
    } catch {
      return 'offline';
    }
    if (res.status === 401) return 'unauthorized';
    if (!res.ok) return 'offline';
    const page = AttemptListResponse.parse(await res.json());
    await log.merge(page.attempts);
    // Saved only after the merge, so a crash in between re-pulls the page instead of skipping it.
    if (page.next) await log.setCursor((cursor = page.next));
    if (page.attempts.length < PULL_LIMIT) return 'ok';
  }
}

const DEBOUNCE_MS = 2000;

/**
 * Keeps the device attempt log in sync with the server for as long as it is mounted.
 * `onUnauthorized` runs once when the server rejects the session; the caller signs the user out.
 * Returns whether the first pull has settled (ok, offline, rejected or failed alike), and whether the device is offline
 * (the browser says so, or the last request couldn't reach the server).
 */
export function useSync({
  log,
  userId,
  fetch: f = fetch,
  onUnauthorized,
}: {
  log: AttemptLog;
  /** Whose log it is: the API refuses it under another user's session. */
  userId: string;
  fetch?: typeof fetch;
  onUnauthorized: () => void;
}) {
  const unauthorized = useRef(onUnauthorized);
  unauthorized.current = onUnauthorized;
  const [pulled, setPulled] = useState(false);
  const [offline, setOffline] = useState(() => !navigator.onLine);

  useEffect(() => {
    let running: Promise<unknown> | null = null;
    let again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    // `asked`: a request was made. An empty outbox flushes 'ok' without one, which says nothing about the network.
    const handle = (status: FlushStatus, asked = true) => {
      if (asked) setOffline(status === 'offline' || !navigator.onLine);
      if (status !== 'unauthorized' || stopped) return;
      stopped = true; // no more requests with a dead session
      unauthorized.current();
    };
    // After unmount the log is closed under in-flight work; those errors are expected.
    const fail = (e: unknown) => void (stopped || console.error('sync failed', e));
    // One flush at a time; a trigger during a flush schedules one more run.
    const flush = () => {
      if (stopped) return;
      if (running) return void (again = true);
      running = flushOutbox(log, postAttempts(f, userId))
        .then((r) => handle(r.status, r.sent > 0 || r.status !== 'ok'), fail)
        .finally(() => {
          running = null;
          if (again) {
            again = false;
            flush();
          }
        });
    };
    // Other devices' attempts: pulled on mount and again whenever the tab returns or the network does.
    let pulling = false;
    const pull = () => {
      if (stopped || pulling) return;
      pulling = true;
      void pullAttempts(log, f, userId)
        .then(handle, fail)
        .finally(() => {
          pulling = false;
          setPulled(true);
        });
    };
    const sync = () => {
      flush();
      pull();
    };
    const debounced = () => {
      clearTimeout(timer);
      timer = setTimeout(flush, DEBOUNCE_MS);
    };
    const onVisible = () => document.visibilityState === 'visible' && sync();
    const onOffline = () => setOffline(true);

    sync();
    // shortcut: a slow first pull may still briefly show theory to a returning learner; upgrade to an aborted fetch if it matters
    const cap = setTimeout(() => setPulled(true), 4000);
    const unsubscribe = log.subscribe(debounced);
    window.addEventListener('online', sync);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(cap);
      unsubscribe();
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [log, f, userId]);
  return { pulled, offline };
}
