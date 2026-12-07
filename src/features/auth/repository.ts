import { and, eq, gte, inArray, isNull, or, sql } from 'drizzle-orm';
import type { Db } from '@/server/db/client';
import { loginAttempts, passwordResets, sessions, users } from '@/server/db/schema';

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

/**
 * Counts and records an attempt in one step, under a per-key lock, so parallel requests
 * cannot all pass the check before any of them is counted. Returns the reserved row ids,
 * or null when a limit is already reached. The row stays as a failure unless released.
 */
export async function reserveAttempts(
  db: Db,
  limits: { key: string; max: number }[],
  since: Date,
  now: Date,
): Promise<string[] | null> {
  return db.transaction(async (tx) => {
    // Sorted so concurrent callers always take locks in the same order (no deadlock).
    for (const { key } of [...limits].sort((a, b) => a.key.localeCompare(b.key))) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
    }
    for (const { key, max } of limits) {
      const recent = await tx
        .select({ id: loginAttempts.id })
        .from(loginAttempts)
        .where(and(eq(loginAttempts.key, key), gte(loginAttempts.at, since)));
      if (recent.length >= max) return null;
    }
    const rows = await tx
      .insert(loginAttempts)
      .values(limits.map(({ key }) => ({ key, at: now })))
      .returning({ id: loginAttempts.id });
    return rows.map((r) => r.id);
  });
}

/** After a successful login: drop this attempt and the pair's earlier failures. */
export async function releaseAttempts(db: Db, ids: string[], pairKey: string | null) {
  await db
    .delete(loginAttempts)
    .where(
      pairKey
        ? or(inArray(loginAttempts.id, ids), eq(loginAttempts.key, pairKey))
        : inArray(loginAttempts.id, ids),
    );
}

export async function findLoginUser(db: Db, email: string) {
  const [row] = await db
    .select({ id: users.id, passwordHash: users.passwordHash, status: users.status })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`);
  return row;
}

/** Open reset links of a user are replaced by the newest one. */
export async function expireOpenResets(db: Db, userId: string, now: Date) {
  await db
    .update(passwordResets)
    .set({ expiresAt: now })
    .where(and(eq(passwordResets.userId, userId), isNull(passwordResets.usedAt)));
}

export async function insertReset(
  db: Db,
  row: { userId: string; tokenHash: string; expiresAt: Date },
) {
  await db.insert(passwordResets).values(row);
}

export async function findResetByHash(db: Db, tokenHash: string) {
  const [row] = await db
    .select()
    .from(passwordResets)
    .where(eq(passwordResets.tokenHash, tokenHash));
  return row;
}

/** Atomic single use: only one concurrent caller gets a row back. */
export async function markResetUsed(db: Db, id: string, now: Date): Promise<boolean> {
  const rows = await db
    .update(passwordResets)
    .set({ usedAt: now })
    .where(and(eq(passwordResets.id, id), isNull(passwordResets.usedAt)))
    .returning({ id: passwordResets.id });
  return rows.length === 1;
}

export async function findActiveUserById(db: Db, id: string) {
  const [row] = await db
    .select({ id: users.id, status: users.status })
    .from(users)
    .where(eq(users.id, id));
  return row;
}

export async function setPasswordHash(db: Db, userId: string, passwordHash: string) {
  await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
}
