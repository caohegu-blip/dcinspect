import { beforeEach, describe, expect, it, vi } from 'vitest';
import { axiosForBackend, SESSION_EVENT } from './http';
import { replaceSession } from '../app/auth';

const values = new Map<string, string>();
const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
const profile = { id: 'one', username: 'one', employeeId: '01', name: '甲', nameTh: null, role: 'inspector' as const, mustChangePassword: false };

beforeEach(() => {
  values.clear();
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('window', { dispatchEvent: vi.fn() });
  vi.stubGlobal('Event', class { constructor(readonly type: string) {} });
});

describe('session replacement and stale request handling', () => {
  it('replaces the token and profile together and notifies session observers', () => {
    replaceSession({ accessToken: 'new', user: profile });
    expect(storage.getItem('dcinspect.accessToken')).toBe('new');
    expect(JSON.parse(storage.getItem('dcinspect.user')!)).toEqual(profile);
    expect(window.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: SESSION_EVENT }));
  });
  it('does not clear a rotated token when an old request returns 401', async () => {
    storage.setItem('dcinspect.accessToken', 'old');
    replaceSession({ accessToken: 'new', user: profile });
    const reject = axiosForBackend.interceptors.response.handlers[0].rejected;
    await expect(reject({ response: { status: 401 }, config: { url: '/api/auth/me', headers: { Authorization: 'Bearer old' } } })).rejects.toBeDefined();
    expect(storage.getItem('dcinspect.accessToken')).toBe('new');
  });
  it('keeps the session after an incorrect current password when /me succeeds', async () => {
    replaceSession({ accessToken: 'new', user: profile });
    const get = vi.spyOn(axiosForBackend, 'get').mockResolvedValueOnce({ data: profile });
    const reject = axiosForBackend.interceptors.response.handlers[0].rejected;
    await expect(reject({ response: { status: 401 }, config: { url: '/api/auth/change-password', headers: { Authorization: 'Bearer new' } } })).rejects.toBeDefined();
    expect(get).toHaveBeenCalledWith('/api/auth/me');
    expect(storage.getItem('dcinspect.accessToken')).toBe('new');
    expect(window.dispatchEvent).toHaveBeenCalledTimes(1);
    get.mockRestore();
  });
  it('clears a genuinely expired password-change JWT after the /me probe rejects it', async () => {
    replaceSession({ accessToken: 'new', user: profile });
    const reject = axiosForBackend.interceptors.response.handlers[0].rejected;
    const get = vi.spyOn(axiosForBackend, 'get').mockImplementationOnce(async () => {
      await expect(reject({ response: { status: 401 }, config: { url: '/api/auth/me', headers: { Authorization: 'Bearer new' } } })).rejects.toBeDefined();
      throw new Error('unauthorized');
    });
    await expect(reject({ response: { status: 401 }, config: { url: '/api/auth/change-password', headers: { Authorization: 'Bearer new' } } })).rejects.toBeDefined();
    expect(storage.getItem('dcinspect.accessToken')).toBeNull();
    get.mockRestore();
  });
  it('clears a 401 for the current token', async () => {
    replaceSession({ accessToken: 'new', user: profile });
    const reject = axiosForBackend.interceptors.response.handlers[0].rejected;
    await expect(reject({ response: { status: 401 }, config: { url: '/api/auth/me', headers: { Authorization: 'Bearer new' } } })).rejects.toBeDefined();
    expect(storage.getItem('dcinspect.accessToken')).toBeNull();
  });
});
