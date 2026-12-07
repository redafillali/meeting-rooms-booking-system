import { describe, expect, it } from 'vitest';
import {
  INVITATION_TTL_HOURS,
  invitationExpiry,
  isInvitationUsable,
} from '@/features/users/domain/invitation';

const now = new Date('2026-01-01T09:00:00Z');

describe('invitation domain', () => {
  it('expires after the TTL', () => {
    expect(invitationExpiry(now).getTime() - now.getTime()).toBe(INVITATION_TTL_HOURS * 3_600_000);
  });

  it.each([
    ['fresh', { usedAt: null, expiresAt: new Date(now.getTime() + 1000) }, true],
    ['expired', { usedAt: null, expiresAt: new Date(now.getTime() - 1000) }, false],
    ['expiring exactly now', { usedAt: null, expiresAt: now }, false],
    ['already used', { usedAt: now, expiresAt: new Date(now.getTime() + 1000) }, false],
  ])('%s', (_n, inv, expected) => expect(isInvitationUsable(inv, now)).toBe(expected));
});
