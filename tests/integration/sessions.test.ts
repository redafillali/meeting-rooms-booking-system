import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { endSession, resolveSession, revokeUserSessions, startSession } from '@/features/auth';
import { createTestDb, resetDb } from '../helpers/db';
import { createFactories } from '../helpers/factories';

const { db, pool } = createTestDb();
const make = createFactories(db);
const t0 = new Date('2026-01-01T09:00:00Z');
const plus = (minutes: number) => new Date(t0.getTime() + minutes * 60_000);

beforeEach(() => resetDb(db));
afterAll(() => pool.end());

describe('sessions', () => {
  it('resolves a fresh session to its user', async () => {
    const user = await make.user({ role: 'manager' });
    const token = await startSession(db, user.id, t0);
    expect(await resolveSession(db, token, plus(5))).toMatchObject({
      id: user.id,
      role: 'manager',
      active: true,
    });
  });

  it('never stores the raw token', async () => {
    const user = await make.user();
    const token = await startSession(db, user.id, t0);
    const { rows } = await pool.query('select token_hash from sessions');
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).not.toBe(token);
  });

  it('rejects unknown and missing tokens', async () => {
    expect(await resolveSession(db, undefined)).toBeNull();
    expect(await resolveSession(db, 'nope')).toBeNull();
  });

  it('expires after idle time and deletes the row', async () => {
    const user = await make.user();
    const token = await startSession(db, user.id, t0);
    expect(await resolveSession(db, token, plus(31))).toBeNull();
    expect((await pool.query('select 1 from sessions')).rowCount).toBe(0);
  });

  it('slides the idle window on use', async () => {
    const user = await make.user();
    const token = await startSession(db, user.id, t0);
    expect(await resolveSession(db, token, plus(25))).not.toBeNull();
    expect(await resolveSession(db, token, plus(50))).not.toBeNull();
  });

  it('refuses a deactivated user', async () => {
    const user = await make.user({ status: 'deactivated' });
    const token = await startSession(db, user.id, t0);
    expect(await resolveSession(db, token, plus(1))).toBeNull();
  });

  it('can be revoked one by one or per user', async () => {
    const user = await make.user();
    const a = await startSession(db, user.id, t0);
    const b = await startSession(db, user.id, t0);
    await endSession(db, a);
    expect(await resolveSession(db, a, plus(1))).toBeNull();
    expect(await resolveSession(db, b, plus(1))).not.toBeNull();
    await revokeUserSessions(db, user.id);
    expect(await resolveSession(db, b, plus(2))).toBeNull();
  });
});
