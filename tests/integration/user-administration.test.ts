import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { resolveSession, startSession } from '@/features/auth';
import { AdminError, changeRole, listUsers, setUserActive } from '@/features/users/administration';
import type { Actor } from '@/server/policies';
import { createTestDb, resetDb } from '../helpers/db';
import { createFactories } from '../helpers/factories';

const { db, pool } = createTestDb();
const make = createFactories(db);
const t0 = new Date('2026-01-01T09:00:00Z');

beforeEach(() => resetDb(db));
afterAll(() => pool.end());

const actorOf = (u: { id: string; role: Actor['role'] }): Actor => ({
  id: u.id,
  role: u.role,
  active: true,
});
const admin = async () => actorOf(await make.user({ role: 'admin' }));
const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof AdminError ? e.code : 'other';
  }
  return 'none';
};
const roleOf = async (id: string) =>
  (await pool.query('select role, status from users where id = $1', [id])).rows[0];
const audit = async () => (await pool.query('select * from audit_log order by at')).rows;

describe('listUsers', () => {
  it('is for administrators only', async () => {
    const a = await admin();
    await make.user({ email: 'b@example.test' });
    expect((await listUsers(db, a)).map((u) => u.email)).toHaveLength(2);
    const manager = actorOf(await make.user({ role: 'manager' }));
    expect(await code(listUsers(db, manager))).toBe('forbidden');
    expect(await code(listUsers(db, { ...a, active: false }))).toBe('forbidden');
  });

  it('never exposes password hashes', async () => {
    const a = await admin();
    await make.user({ passwordHash: 'secret-hash' });
    expect(JSON.stringify(await listUsers(db, a))).not.toContain('secret-hash');
  });
});

describe('changeRole', () => {
  it('changes the role, signs the user out and records an audit entry', async () => {
    const a = await admin();
    const target = await make.user({ role: 'user' });
    const bystander = await make.user();
    const session = await startSession(db, target.id, t0);
    const other = await startSession(db, bystander.id, t0);

    await changeRole(db, a, { userId: target.id, role: 'manager' });

    expect((await roleOf(target.id)).role).toBe('manager');
    expect(await resolveSession(db, session, t0)).toBeNull();
    expect(await resolveSession(db, other, t0)).not.toBeNull();
    const [entry] = await audit();
    expect(entry).toMatchObject({
      actor_id: a.id,
      action: 'user.role_changed',
      entity: 'user',
      entity_id: target.id,
      details: { from: 'user', to: 'manager' },
    });
  });

  it('does nothing and records nothing when the role is unchanged', async () => {
    const a = await admin();
    const target = await make.user({ role: 'user' });
    const session = await startSession(db, target.id, t0);
    await changeRole(db, a, { userId: target.id, role: 'user' });
    expect(await audit()).toHaveLength(0);
    expect(await resolveSession(db, session, t0)).not.toBeNull();
  });

  it.each([
    ['manager', 'manager'],
    ['user', 'user'],
  ] as const)('is refused for a %s', async (_n, role) => {
    const actor = actorOf(await make.user({ role }));
    const target = await make.user();
    expect(await code(changeRole(db, actor, { userId: target.id, role: 'admin' }))).toBe(
      'forbidden',
    );
    expect((await roleOf(target.id)).role).toBe('user');
  });

  it('refuses changing your own role', async () => {
    const a = await admin();
    expect(await code(changeRole(db, a, { userId: a.id, role: 'user' }))).toBe('self_change');
  });

  it('lets an admin demote another admin, always leaving an active administrator', async () => {
    const a = await admin();
    const other = await make.user({ role: 'admin' });
    await changeRole(db, a, { userId: other.id, role: 'user' });
    const { rows } = await pool.query(
      "select count(*)::int as n from users where role = 'admin' and status = 'active'",
    );
    expect(rows[0].n).toBe(1);
    // the remaining admin cannot demote or deactivate themselves
    expect(await code(changeRole(db, a, { userId: a.id, role: 'user' }))).toBe('self_change');
    expect(await code(setUserActive(db, a, { userId: a.id, active: false }))).toBe('self_change');
  });

  it('keeps one administrator when two demote each other at once', async () => {
    const a = await admin();
    const b = await admin();
    const results = await Promise.all([
      code(changeRole(db, a, { userId: b.id, role: 'user' })),
      code(changeRole(db, b, { userId: a.id, role: 'user' })),
    ]);
    // The loser was demoted by the winner while waiting, so it is no longer allowed to act.
    expect(results.filter((r) => r === 'none')).toHaveLength(1);
    expect(results.filter((r) => r === 'forbidden')).toHaveLength(1);
    const { rows } = await pool.query("select count(*)::int as n from users where role = 'admin'");
    expect(rows[0].n).toBe(1);
  });

  it('refuses an actor demoted or deactivated after their session was read', async () => {
    const stale = await admin();
    const target = await make.user();
    await pool.query("update users set role = 'user' where id = $1", [stale.id]);
    expect(await code(changeRole(db, stale, { userId: target.id, role: 'manager' }))).toBe(
      'forbidden',
    );
    await pool.query("update users set role = 'admin', status = 'deactivated' where id = $1", [
      stale.id,
    ]);
    expect(await code(setUserActive(db, stale, { userId: target.id, active: false }))).toBe(
      'forbidden',
    );
    expect((await roleOf(target.id)).status).toBe('active');
  });

  it('reports unknown users and bad input', async () => {
    const a = await admin();
    expect(
      await code(
        changeRole(db, a, { userId: '00000000-0000-4000-8000-000000000000', role: 'user' }),
      ),
    ).toBe('not_found');
    expect(await code(changeRole(db, a, { userId: 'nope', role: 'user' }))).toBe('invalid_input');
    expect(await code(changeRole(db, a, { userId: a.id, role: 'root' }))).toBe('invalid_input');
  });
});

describe('setUserActive', () => {
  it('deactivates, ends sessions and audits; reactivation is audited too', async () => {
    const a = await admin();
    const target = await make.user();
    const session = await startSession(db, target.id, t0);

    await setUserActive(db, a, { userId: target.id, active: false });
    expect((await roleOf(target.id)).status).toBe('deactivated');
    expect(await resolveSession(db, session, t0)).toBeNull();

    await setUserActive(db, a, { userId: target.id, active: true });
    expect((await roleOf(target.id)).status).toBe('active');
    expect((await audit()).map((e) => e.action)).toEqual(['user.deactivated', 'user.reactivated']);
  });

  it('refuses self-deactivation and non-admins', async () => {
    const a = await admin();
    expect(await code(setUserActive(db, a, { userId: a.id, active: false }))).toBe('self_change');
    const manager = actorOf(await make.user({ role: 'manager' }));
    expect(await code(setUserActive(db, manager, { userId: a.id, active: false }))).toBe(
      'forbidden',
    );
  });

  it('is a no-op when the status already matches', async () => {
    const a = await admin();
    const target = await make.user();
    await setUserActive(db, a, { userId: target.id, active: true });
    expect(await audit()).toHaveLength(0);
  });

  it('rejects bad input', async () => {
    const a = await admin();
    expect(await code(setUserActive(db, a, { userId: 'x', active: 'yes' }))).toBe('invalid_input');
  });
});
