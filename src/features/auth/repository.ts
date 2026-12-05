import { and, eq, gte, sql } from 'drizzle-orm';
import type { Db } from '@/server/db/client';
import { loginAttempts, sessions, users } from '@/server/db/schema';

export async function insertSession(
  db: Db,
  row: { userId: string; tokenHash: string; expiresAt: Date; now: Date },
) {
  const { now, ...rest } = row;
  await db.insert(sessions).values({ ...rest, createdAt: now, lastSeenAt: now });
}

export async function findSessionWithUser(db: Db, tokenHash: string) {
  const [row] = await db
    .select({
      sessionId: sessions.id,
      createdAt: sessions.createdAt,
      lastSeenAt: sessions.lastSeenAt,
      user: {
        id: users.id,
        role: users.role,
        status: users.status,
        name: users.name,
        locale: users.locale,
      },
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, tokenHash));
  return row;
}

export async function touchSession(db: Db, sessionId: string, now: Date) {
  await db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, sessionId));
}

export async function deleteSessionByHash(db: Db, tokenHash: string) {
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

/** Used on role change, deactivation and password change (S2: revocation). */
export async function deleteSessionsForUser(db: Db, userId: string) {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export async function recordFailure(db: Db, keys: string[], at: Date) {
  await db.insert(loginAttempts).values(keys.map((key) => ({ key, at })));
}

export async function countFailures(db: Db, key: string, since: Date): Promise<number> {
  const rows = await db
    .select({ id: loginAttempts.id })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.key, key), gte(loginAttempts.at, since)));
  return rows.length;
}

export async function clearFailures(db: Db, key: string) {
  await db.delete(loginAttempts).where(eq(loginAttempts.key, key));
}

export async function findLoginUser(db: Db, email: string) {
  const [row] = await db
    .select({ id: users.id, passwordHash: users.passwordHash, status: users.status })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`);
  return row;
}
