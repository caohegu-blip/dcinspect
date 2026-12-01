import { describe, expect, it } from 'vitest';
import { axiosForBackend } from './http';

describe('axios language header', () => {
  it('adds Accept-Language from the persisted language', async () => {
    (globalThis as any).localStorage = { getItem: () => 'th', setItem: () => undefined };
    const config = await axiosForBackend.interceptors.request.handlers[0].fulfilled({ headers: {} } as any);
    expect(config.headers['Accept-Language']).toBe('th');
  });
});
