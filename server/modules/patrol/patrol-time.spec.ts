import { describe, expect, it } from 'vitest';
import { toBangkok } from './patrol-time';

describe('Thailand patrol time', () => {
  it('converts UTC instants to Bangkok local time', () => {
    const utcMidnight = new Date('2026-11-30T00:00:00.000Z');

    expect(toBangkok(utcMidnight).format('YYYY-MM-DD HH:mm Z')).toBe(
      '2026-11-30 07:00 +07:00',
    );
  });
});
