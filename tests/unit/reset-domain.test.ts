import { describe, expect, it } from 'vitest';
import {
  isResetUsable,
  RESET_TTL_MINUTES,
  resetExpiry,
  resetLimits,
} from '@/features/auth/domain/reset';

const now = new Date('2026-01-01T09:00:00Z');

describe('reset domain', () => {
  it('expires after the TTL', () => {
    expect(resetExpiry(now).getTime() - now.getTime()).toBe(RESET_TTL_MINUTES * 60_000);
  });

  it.each([
    ['fresh', null, 1000, true],
    ['expired', null, -1000, false],
    ['used', now, 1000, false],
  ])('%s', (_n, usedAt, offset, expected) => {
    expect(isResetUsable({ usedAt, expiresAt: new Date(now.getTime() + offset) }, now)).toBe(
      expected,
    );
  });

  it('skips the IP limit when the IP is unknown', () => {
    expect(resetLimits('a@b.c', null).map((l) => l.key)).toEqual(['reset-email:a@b.c']);
    expect(resetLimits('a@b.c', '1.2.3.4')).toHaveLength(3);
  });
});
