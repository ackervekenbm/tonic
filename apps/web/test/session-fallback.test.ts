import { afterEach, describe, expect, it, vi } from 'vitest';
import { withOfflineUser } from '../src/lib/auth';

type State = Parameters<typeof withOfflineUser>[0];
const user = { id: 'u1', email: 'a@example.com', name: 'A', image: null };
const signedIn = { data: { user, session: { token: 'secret' } }, error: null, isPending: false };
const networkDown: State = { data: null, error: new TypeError('Failed to fetch'), isPending: false };

afterEach(() => {
  vi.restoreAllMocks();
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
