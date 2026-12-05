import { describe, expect, it } from 'vitest';
import {
  isSessionExpired,
  SESSION_ABSOLUTE_HOURS,
  SESSION_IDLE_MINUTES,
} from '@/features/auth/domain/sessions';
import { generateToken, hashToken } from '@/features/auth/domain/tokens';

const t0 = new Date('2026-01-01T09:00:00Z');
const plus = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000);

describe('tokens', () => {
  it('are unique, long and hashed deterministically', () => {
    const a = generateToken();
    expect(a).not.toBe(generateToken());
    expect(a.length).toBeGreaterThanOrEqual(43); // 256 bits in base64url
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(a)).not.toContain(a);
  });
});

describe('isSessionExpired', () => {
  const s = { createdAt: t0, lastSeenAt: t0 };
  it('lives through activity within the idle window', () => {
    expect(isSessionExpired(s, plus(t0, SESSION_IDLE_MINUTES))).toBe(false);
  });
  it('dies after the idle window', () => {
    expect(isSessionExpired(s, plus(t0, SESSION_IDLE_MINUTES + 1))).toBe(true);
  });
  it('dies at the absolute lifetime even when active', () => {
    const active = { createdAt: t0, lastSeenAt: plus(t0, SESSION_ABSOLUTE_HOURS * 60 - 1) };
    expect(isSessionExpired(active, plus(t0, SESSION_ABSOLUTE_HOURS * 60 + 1))).toBe(true);
  });
});
