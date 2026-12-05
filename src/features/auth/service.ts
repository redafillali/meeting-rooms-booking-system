import type { Db } from '@/server/db/client';
import type { Actor } from '@/server/policies';
import { isSessionExpired, sessionExpiry } from './domain/sessions';
import { generateToken, hashToken } from './domain/tokens';
import * as repo from './repository';

/** Starts a session and returns the raw token, which the caller puts in the cookie. */
export async function startSession(db: Db, userId: string, now = new Date()): Promise<string> {
  const token = generateToken();
  await repo.insertSession(db, {
    userId,
    tokenHash: hashToken(token),
    expiresAt: sessionExpiry(now),
    now,
  });
  return token;
}

type SessionUser = Actor & { name: string; locale: 'en' | 'fr' };

/** Resolves a cookie token to a user, or null. Expired and deactivated sessions are removed. */
export async function resolveSession(
  db: Db,
  token: string | undefined,
  now = new Date(),
): Promise<SessionUser | null> {
  if (!token) return null;
  const tokenHash = hashToken(token);
  const row = await repo.findSessionWithUser(db, tokenHash);
  if (!row) return null;
  if (isSessionExpired(row, now) || row.user.status !== 'active') {
    await repo.deleteSessionByHash(db, tokenHash);
    return null;
  }
  await repo.touchSession(db, row.sessionId, now);
  const { status, ...rest } = row.user;
  return { ...rest, active: status === 'active' };
}

export async function endSession(db: Db, token: string | undefined) {
  if (token) await repo.deleteSessionByHash(db, hashToken(token));
}

export const revokeUserSessions = repo.deleteSessionsForUser;
