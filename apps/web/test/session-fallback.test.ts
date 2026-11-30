// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('better-auth/react', () => ({ createAuthClient: () => ({ signOut: vi.fn(), useSession: vi.fn() }) }));

import { renderHook, waitFor } from '@testing-library/react';
import { authClient, clearSignOutPending, forgetLastUser, signOut, signOutSettled, useSession, withOfflineUser } from '../src/lib/auth';

type State = Parameters<typeof withOfflineUser>[0];
const user = { id: 'u1', email: 'a@example.com', name: 'A', image: null };
const signedIn = { data: { user, session: { token: 'secret' } }, error: null, isPending: false };
const networkDown: State = { data: null, error: new TypeError('Failed to fetch'), isPending: false };

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  localStorage.clear();
});

describe('withOfflineUser', () => {
  it('keeps the last signed-in user when the session check cannot reach the server', () => {
    withOfflineUser(signedIn);
    const stored = localStorage.getItem('tonic.lastUser') ?? '';
    expect(JSON.parse(stored)).toEqual({ id: 'u1', email: 'a@example.com', name: 'A' }); // never the token
    const s = withOfflineUser(networkDown);
    expect(s.data?.user).toEqual({ id: 'u1', email: 'a@example.com', name: 'A' });
    expect(s.error).toBeNull();
  });

  it('uses it for server errors other than 401 too', () => {
    withOfflineUser(signedIn);
    expect(withOfflineUser<State>({ data: null, error: { status: 502 }, isPending: false }).data?.user.id).toBe('u1');
  });

  it('does not use it on a 401, and forgets it once signed out', () => {
    withOfflineUser(signedIn);
    const rejected: State = { data: null, error: { status: 401 }, isPending: false };
    expect(withOfflineUser(rejected)).toBe(rejected);
    withOfflineUser<State>({ data: null, error: null, isPending: false });
    expect(localStorage.getItem('tonic.lastUser')).toBeNull();
    expect(withOfflineUser(networkDown)).toBe(networkDown);
  });

  it('ignores a stored user of the wrong shape', () => {
    for (const bad of ['{not json', 'null', '"u1"', '{"id":1,"email":"a@example.com"}', '{"id":"u1"}']) {
      localStorage.setItem('tonic.lastUser', bad);
      expect(withOfflineUser(networkDown)).toBe(networkDown);
    }
  });

  it('writes the stored user only when it changes', () => {
    const set = vi.spyOn(Storage.prototype, 'setItem');
    withOfflineUser(signedIn);
    withOfflineUser(signedIn);
    expect(set).toHaveBeenCalledTimes(1);
  });

  it('forgetLastUser removes it', () => {
    withOfflineUser(signedIn);
    forgetLastUser();
    expect(withOfflineUser(networkDown)).toBe(networkDown);
  });

  it('passes the state through with no stored user or broken storage', () => {
    expect(withOfflineUser(networkDown)).toBe(networkDown);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => withOfflineUser(signedIn)).not.toThrow();
    expect(withOfflineUser(networkDown)).toBe(networkDown);
  });
});

describe('sign-out that cannot reach the server', () => {
  const refetch = vi.fn();
  const online = (on: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(on);
  const sessionIs = (v: object) => vi.mocked(authClient.useSession).mockReturnValue({ ...v, refetch } as never);

  it('sets the pending flag when signOut rejects or returns an error', async () => {
    vi.mocked(authClient.signOut).mockRejectedValue(new TypeError('Failed to fetch'));
    await signOut();
    expect(localStorage.getItem('tonic.signOutPending')).toBe('1');
    localStorage.clear();
    vi.mocked(authClient.signOut).mockResolvedValue({ data: null, error: { status: 0 } } as never);
    await signOut();
    expect(localStorage.getItem('tonic.signOutPending')).toBe('1');
  });

  it('finishes the sign-out once on the next online mount, then reports signed out', async () => {
    online(true);
    localStorage.setItem('tonic.signOutPending', '1');
    sessionIs(signedIn);
    const out = vi.mocked(authClient.signOut);
    out.mockResolvedValue({ data: { success: true }, error: null } as never);
    const { result } = renderHook(() => useSession());
    expect(result.current.data).toBeNull();
    await waitFor(() => expect(localStorage.getItem('tonic.signOutPending')).toBeNull());
    expect(out).toHaveBeenCalledTimes(1);
    expect(refetch).toHaveBeenCalled();
  });

  it('offline with the flag set: signed out, never the stored user', () => {
    online(false);
    localStorage.setItem('tonic.signOutPending', '1');
    localStorage.setItem('tonic.lastUser', JSON.stringify({ id: 'u1', email: 'a@example.com', name: 'A' }));
    sessionIs(networkDown);
    const out = vi.mocked(authClient.signOut);
    const { result } = renderHook(() => useSession());
    expect(result.current.data).toBeNull();
    expect(result.current.isPending).toBe(false);
    expect(out).not.toHaveBeenCalled();
  });

  it('retries again when the device comes back online, once per event', async () => {
    const on = online(false);
    localStorage.setItem('tonic.signOutPending', '1');
    sessionIs(signedIn);
    const out = vi.mocked(authClient.signOut);
    out.mockResolvedValue({ data: null, error: { status: 0 } } as never);
    renderHook(() => useSession());
    expect(out).not.toHaveBeenCalled();
    on.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(out).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem('tonic.signOutPending')).toBe('1'); // failed: kept, no loop
    await new Promise((r) => setTimeout(r));
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(out).toHaveBeenCalledTimes(2));
  });

  it('a sign-in waits for a retried sign-out in flight, whose response clears the cookie', async () => {
    online(true);
    localStorage.setItem('tonic.signOutPending', '1');
    sessionIs(signedIn);
    let finish!: (v: unknown) => void;
    vi.mocked(authClient.signOut).mockReturnValue(new Promise((r) => (finish = r)) as never);
    renderHook(() => useSession());
    let settled = false;
    void signOutSettled().then(() => (settled = true));
    await new Promise((r) => setTimeout(r));
    expect(settled).toBe(false);
    finish({ data: { success: true }, error: null });
    await waitFor(() => expect(settled).toBe(true));
  });

  it('a fresh sign-in clears the flag, so the session is reported', () => {
    online(false);
    localStorage.setItem('tonic.signOutPending', '1');
    sessionIs(signedIn);
    expect(renderHook(() => useSession()).result.current.data).toBeNull();
    clearSignOutPending();
    expect(renderHook(() => useSession()).result.current.data?.user.id).toBe('u1');
  });
});
