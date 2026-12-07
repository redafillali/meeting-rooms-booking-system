import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from '@/server/db/client';
import { auditLog, invitations, users } from '@/server/db/schema';

export async function countAdmins(db: Db): Promise<number> {
  return (await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin'))).length;
}

export async function insertUser(db: Db, row: typeof users.$inferInsert) {
  const [created] = await db.insert(users).values(row).returning({ id: users.id });
  return created!;
}

export async function findUserByEmail(db: Db, email: string) {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`);
  return row;
}

export async function insertInvitation(db: Db, row: typeof invitations.$inferInsert) {
  await db.insert(invitations).values(row);
}

/** Pending invitations for an address are replaced by the new one. */
export async function expireOpenInvitations(db: Db, email: string, now: Date) {
  await db
    .update(invitations)
    .set({ expiresAt: now })
    .where(and(sql`lower(${invitations.email}) = ${email}`, isNull(invitations.usedAt)));
}

export async function findInvitationByHash(db: Db, tokenHash: string) {
  const [row] = await db.select().from(invitations).where(eq(invitations.tokenHash, tokenHash));
  return row;
}

/** Atomic single use: only one concurrent caller gets a row back. */
export async function markInvitationUsed(db: Db, id: string, now: Date): Promise<boolean> {
  const rows = await db
    .update(invitations)
    .set({ usedAt: now })
    .where(and(eq(invitations.id, id), isNull(invitations.usedAt)))
    .returning({ id: invitations.id });
  return rows.length === 1;
}

/** The identity used for permission checks, loaded fresh from the database. */
export async function findActor(db: Db, id: string) {
  const [row] = await db
    .select({ id: users.id, role: users.role, status: users.status })
    .from(users)
    .where(eq(users.id, id));
  return row && { id: row.id, role: row.role, active: row.status === 'active' };
}

export async function listUsers(db: Db) {
  return db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      status: users.status,
    })
    .from(users)
    .orderBy(users.email);
}

export async function countActiveAdmins(db: Db): Promise<number> {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, 'admin'), eq(users.status, 'active')));
  return rows.length;
}

export async function findUserForUpdate(db: Db, id: string) {
  const [row] = await db
    .select({ id: users.id, role: users.role, status: users.status })
    .from(users)
    .where(eq(users.id, id));
  return row;
}

export async function updateRole(db: Db, id: string, role: (typeof users.$inferSelect)['role']) {
  await db.update(users).set({ role }).where(eq(users.id, id));
}

export async function updateStatus(
  db: Db,
  id: string,
  status: (typeof users.$inferSelect)['status'],
) {
  await db.update(users).set({ status }).where(eq(users.id, id));
}

/** S8: append-only trail of role changes and deactivations. */
export async function insertAudit(
  db: Db,
  row: { actorId: string; action: string; entityId: string; details: Record<string, unknown> },
) {
  await db.insert(auditLog).values({ ...row, entity: 'user' });
}
