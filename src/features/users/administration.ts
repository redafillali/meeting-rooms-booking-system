import { sql } from 'drizzle-orm';
import { revokeUserSessions } from '@/features/auth';
import type { Db } from '@/server/db/client';
import { insertAudit } from '@/server/audit';
import { can, type Actor } from '@/server/policies';
import * as repo from './repository';
import { changeRoleSchema, setActiveSchema } from './schemas';

export class AdminError extends Error {
  constructor(readonly code: 'forbidden' | 'invalid_input' | 'not_found' | 'self_change') {
    super(code);
  }
}

export async function listUsers(db: Db, actor: Actor) {
  if (!can(actor, 'users:list')) throw new AdminError('forbidden');
  return repo.listUsers(db);
}

/**
 * Runs a change on one user under a lock shared by all admin changes. The actor is checked on
 * fresh data inside the lock and cannot target themselves, so an active administrator (the
 * actor) always remains: two admins demoting each other at once leaves exactly one.
 */
async function withTarget(
  db: Db,
  actor: Actor,
  permission: 'users:change_role' | 'users:deactivate',
  userId: string,
  change: (
    tx: Db,
    target: NonNullable<Awaited<ReturnType<typeof repo.findUserForUpdate>>>,
  ) => Promise<void>,
) {
  if (!can(actor, permission)) throw new AdminError('forbidden');
  if (userId === actor.id) throw new AdminError('self_change');
  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    await t.execute(sql`select pg_advisory_xact_lock(hashtext('creno.admin_changes'))`);
    // The actor came from a session read earlier: check the permission again on fresh data,
    // now that no other admin change can run, so a demotion in between takes effect.
    const current = await repo.findActor(t, actor.id);
    if (!current || !can(current, permission)) throw new AdminError('forbidden');
    const target = await repo.findUserForUpdate(t, userId);
    if (!target) throw new AdminError('not_found');
    await change(t, target);
  });
}

export async function changeRole(db: Db, actor: Actor, input: unknown): Promise<void> {
  const parsed = changeRoleSchema.safeParse(input);
  if (!parsed.success) throw new AdminError('invalid_input');
  const { userId, role } = parsed.data;

  await withTarget(db, actor, 'users:change_role', userId, async (tx, target) => {
    if (target.role === role) return;
    await repo.updateRole(tx, userId, role);
    // S2: a privilege change ends the user's sessions so the new role applies on next login.
    await revokeUserSessions(tx, userId);
    await insertAudit(tx, {
      actorId: actor.id,
      action: 'user.role_changed',
      entity: 'user',
      entityId: userId,
      details: { from: target.role, to: role },
    });
  });
}

export async function setUserActive(db: Db, actor: Actor, input: unknown): Promise<void> {
  const parsed = setActiveSchema.safeParse(input);
  if (!parsed.success) throw new AdminError('invalid_input');
  const { userId, active } = parsed.data;

  await withTarget(db, actor, 'users:deactivate', userId, async (tx, target) => {
    if ((target.status === 'active') === active) return;
    await repo.updateStatus(tx, userId, active ? 'active' : 'deactivated');
    if (!active) await revokeUserSessions(tx, userId);
    await insertAudit(tx, {
      actorId: actor.id,
      action: active ? 'user.reactivated' : 'user.deactivated',
      entity: 'user',
      entityId: userId,
      details: {},
    });
  });
}
