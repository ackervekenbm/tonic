import { useNavigate } from '@tanstack/react-router';
import { AttemptListResponse } from '@tonic/shared';
import { useEffect } from 'react';
import { getAttempts, postAttempts } from '../lib/api';
import { flushOutbox, type AttemptLog, type FlushStatus } from './outbox';

// shortcut: the cursor is the highest synced id, so an older attempt uploaded later by another
// device is not pulled; upgrade to a server-side sequence cursor when multi-device use matters.
export async function pullAttempts(log: AttemptLog, f: typeof fetch): Promise<FlushStatus> {
  let after = await log.lastSyncedId();
  for (;;) {
    let res: Response;
    try {
      res = await getAttempts(f, after);
    } catch {
      return 'offline';
    }
    if (res.status === 401) return 'unauthorized';
    if (!res.ok) return 'offline';
    const page = AttemptListResponse.parse(await res.json());
    await log.merge(page.attempts);
    if (!page.next) return 'ok';
    after = page.next;
  }
}

const DEBOUNCE_MS = 2000;

/** Keeps the device attempt log in sync with the server for as long as the shell is mounted. */
export function useSync({ log, fetch: f = fetch }: { log: AttemptLog; fetch?: typeof fetch }) {
  const navigate = useNavigate();

  useEffect(() => {
    let running: Promise<unknown> | null = null;
    let again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const handle = (status: FlushStatus) => {
      if (status === 'unauthorized' && !stopped) void navigate({ to: '/login' });
    };
    // One flush at a time; a trigger during a flush schedules one more run.
    const flush = () => {
      if (running) return void (again = true);
      running = flushOutbox(log, postAttempts(f))
        .then((r) => handle(r.status))
        .finally(() => {
          running = null;
          if (again && !stopped) {
            again = false;
            flush();
          }
        });
    };
    const debounced = () => {
      clearTimeout(timer);
      timer = setTimeout(flush, DEBOUNCE_MS);
    };
    const onVisible = () => document.visibilityState === 'visible' && flush();

    flush();
    void pullAttempts(log, f).then(handle);
    const unsubscribe = log.subscribe(debounced);
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener('online', flush);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [log, f, navigate]);
}
