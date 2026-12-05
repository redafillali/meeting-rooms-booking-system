import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import * as schema from '@/server/db/schema';
import { createTestDb, resetDb } from '../helpers/db';
import { createFactories, period } from '../helpers/factories';

const { db, pool } = createTestDb();
const make = createFactories(db);

beforeEach(() => resetDb(db));
afterAll(() => pool.end());

// Drizzle wraps driver errors; the Postgres message sits on the cause.
async function failure(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const err = e as Error & { cause?: Error };
    return `${err.message} ${err.cause?.message ?? ''}`;
  }
  throw new Error('expected the promise to reject');
}

describe('bookings_no_overlap', () => {
  const slot = period('2026-03-02T09:00:00Z', '2026-03-02T10:00:00Z');

  it('rejects an overlapping confirmed booking in the same room', async () => {
    const room = await make.room();
    await make.booking({ roomId: room.id, period: slot });
    const msg = await failure(
      make.booking({
        roomId: room.id,
        period: period('2026-03-02T09:30:00Z', '2026-03-02T10:30:00Z'),
      }),
    );
    expect(msg).toContain('bookings_no_overlap');
  });

  it('allows back-to-back bookings and other rooms', async () => {
    const room = await make.room();
    await make.booking({ roomId: room.id, period: slot });
    await make.booking({
      roomId: room.id,
      period: period('2026-03-02T10:00:00Z', '2026-03-02T11:00:00Z'),
    });
    await make.booking({ period: slot });
  });

  it('ignores cancelled bookings', async () => {
    const room = await make.room();
    await make.booking({ roomId: room.id, period: slot, status: 'cancelled' });
    await make.booking({ roomId: room.id, period: slot });
  });

  it('lets exactly one of many concurrent attempts win', async () => {
    const room = await make.room();
    const owner = await make.user();
    const attempts = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        make.booking({ roomId: room.id, ownerId: owner.id, period: slot }),
      ),
    );
    expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
  });

  it('rejects empty and unbounded periods', async () => {
    const msg = await failure(
      make.booking({ period: '[2026-03-02T09:00:00Z,2026-03-02T09:00:00Z)' }),
    );
    expect(msg).toContain('bookings_period_valid');
  });
});

describe('users', () => {
  it('treats e-mail as case-insensitive unique', async () => {
    await make.user({ email: 'Ada@Example.test' });
    const msg = await failure(make.user({ email: 'ada@example.test' }));
    expect(msg).toContain('users_email_lower_idx');
  });
});

describe('audit_log', () => {
  it('is append-only', async () => {
    const [row] = await db
      .insert(schema.auditLog)
      .values({ action: 'user.role_changed', entity: 'user', entityId: 'x' })
      .returning();
    expect(
      await failure(
        db.update(schema.auditLog).set({ action: 'y' }).where(eq(schema.auditLog.id, row!.id)),
      ),
    ).toContain('append-only');
    expect(await failure(db.delete(schema.auditLog))).toContain('append-only');
    const res = await db.execute(sql`select count(*)::int as n from audit_log`);
    expect((res.rows[0] as { n: number }).n).toBe(1);
    expect(await failure(db.execute(sql`truncate table audit_log`))).toContain('append-only');
  });
});
