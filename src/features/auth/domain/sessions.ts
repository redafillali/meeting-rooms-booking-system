export const SESSION_IDLE_MINUTES = 30;
export const SESSION_ABSOLUTE_HOURS = 12;
export const SESSION_COOKIE = 'creno_session';

export type SessionTimes = { createdAt: Date; lastSeenAt: Date };

/** A session dies after an idle gap or after its absolute lifetime, whichever comes first. */
export function isSessionExpired(s: SessionTimes, now: Date): boolean {
  const idleMs = now.getTime() - s.lastSeenAt.getTime();
  const ageMs = now.getTime() - s.createdAt.getTime();
  return idleMs > SESSION_IDLE_MINUTES * 60_000 || ageMs > SESSION_ABSOLUTE_HOURS * 3_600_000;
}

export function sessionExpiry(createdAt: Date): Date {
  return new Date(createdAt.getTime() + SESSION_ABSOLUTE_HOURS * 3_600_000);
}
