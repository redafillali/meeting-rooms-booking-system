import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  BookingError,
  cancelBooking,
  createBooking,
  getBookingForEdit,
  listMyBookings,
  updateBooking,
} from '@/features/bookings/service';
import type { Actor } from '@/server/policies';
import { createTestDb, resetDb } from '../helpers/db';
import { createFactories } from '../helpers/factories';

const { db, pool } = createTestDb();
const make = createFactories(db);
// Monday 08:00 in Paris (UTC+1 in January).
const NOW = new Date('2026-01-12T07:00:00Z');

beforeEach(() => resetDb(db));
afterAll(() => pool.end());

const actorOf = (u: { id: string; role: Actor['role'] }): Actor => ({
  id: u.id,
  role: u.role,
  active: true,
});
const as = async (role: Actor['role'] = 'user') => actorOf(await make.user({ role }));
const parisRoom = async (extra: Record<string, unknown> = {}) => {
  const site = await make.site({ timezone: 'Europe/Paris' });
  return make.room({ siteId: site.id, capacity: 8, ...extra });
};
const input = (roomId: string, extra: Record<string, unknown> = {}) => ({
  roomId,
  date: '2026-01-13',
  startTime: '09:00',
  endTime: '10:00',
  title: 'Weekly sync',
  attendees: 4,
  ...extra,
});
const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof BookingError ? e.code : `other:${(e as Error).message}`;
  }
  return 'none';
};
const rows = async (sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows;

describe('createBooking', () => {
  it('stores the period in UTC from the room time zone, with an outbox entry', async () => {
    const user = await as();
    const room = await parisRoom();
    const { id } = await createBooking(db, user, input(room.id), NOW);

    const [b] = await rows(
      "select title, status, lower(period) at time zone 'utc' as s, upper(period) at time zone 'utc' as e from bookings where id = $1",
      [id],
    );
    expect(b).toMatchObject({ title: 'Weekly sync', status: 'confirmed' });
    expect(b.s.toISOString()).toBe('2026-01-13T08:00:00.000Z');
    expect(b.e.toISOString()).toBe('2026-01-13T09:00:00.000Z');

    const [o] = await rows('select type, recipient_id, status, payload from notification_outbox');
    expect(o).toMatchObject({
      type: 'booking.confirmed',
      recipient_id: user.id,
      status: 'pending',
    });
    expect(o.payload).toMatchObject({
      bookingId: id,
      roomName: room.name,
      timeZone: 'Europe/Paris',
    });
  });

  it('reports every broken rule', async () => {
    const user = await as();
    const room = await parisRoom();
    const err = await createBooking(
      db,
      user,
      input(room.id, { startTime: '06:00', endTime: '14:00', attendees: 20 }),
      NOW,
    ).catch((e) => e);
    expect(err).toBeInstanceOf(BookingError);
    expect(err.code).toBe('rules');
    expect(err.violations).toEqual(['too_long', 'outside_opening_hours', 'over_capacity']);
    expect(await rows('select 1 from bookings')).toHaveLength(0);
    expect(await rows('select 1 from notification_outbox')).toHaveLength(0);
  });

  it('applies the per-room rules', async () => {
    const user = await as();
    const room = await parisRoom({ rules: { maxDurationMinutes: 30, minNoticeMinutes: 60 * 48 } });
    const err = await createBooking(db, user, input(room.id), NOW).catch((e) => e);
    expect(err.violations).toEqual(['too_long', 'too_soon']);
  });

  it('refuses a conflicting slot but allows back-to-back bookings', async () => {
    const [a, b] = [await as(), await as()];
    const room = await parisRoom();
    await createBooking(db, a, input(room.id), NOW);
    expect(
      await code(
        createBooking(db, b, input(room.id, { startTime: '09:30', endTime: '10:30' }), NOW),
      ),
    ).toBe('conflict');
    expect(
      await code(
        createBooking(db, b, input(room.id, { startTime: '10:00', endTime: '11:00' }), NOW),
      ),
    ).toBe('none');
    expect(await rows('select 1 from bookings')).toHaveLength(2);
  });

  it('does not conflict across rooms', async () => {
    const user = await as();
    const [r1, r2] = [await parisRoom(), await parisRoom()];
    await createBooking(db, user, input(r1.id), NOW);
    expect(await code(createBooking(db, user, input(r2.id), NOW))).toBe('none');
  });

  it('refuses inactive and unknown rooms, bad input and deactivated users', async () => {
    const user = await as();
    const room = await parisRoom({ active: false });
    expect(await code(createBooking(db, user, input(room.id), NOW))).toBe('room_inactive');
    expect(
      await code(createBooking(db, user, input('00000000-0000-4000-8000-000000000000'), NOW)),
    ).toBe('not_found');
    expect(await code(createBooking(db, user, input(room.id, { title: '  ' }), NOW))).toBe(
      'invalid_input',
    );
    expect(await code(createBooking(db, user, input(room.id, { date: '2026-02-30' }), NOW))).toBe(
      'invalid_input',
    );
    const active = await parisRoom();
    await pool.query("update users set status = 'deactivated' where id = $1", [user.id]);
    expect(await code(createBooking(db, user, input(active.id), NOW))).toBe('forbidden');
  });

  it('lets a booking run to midnight with 24:00', async () => {
    const user = await as();
    const room = await parisRoom({ openTo: '24:00', rules: { maxDurationMinutes: 600 } });
    await createBooking(db, user, input(room.id, { startTime: '22:00', endTime: '24:00' }), NOW);
    const edit = await getBookingForEdit(
      db,
      user,
      { id: (await rows('select id from bookings'))[0].id },
      NOW,
    );
    expect(edit).toMatchObject({ startTime: '22:00', endTime: '24:00', date: '2026-01-13' });
  });
});

describe('concurrency (P5-5)', () => {
  it('lets exactly one of ten parallel bookings of the same slot win', async () => {
    const users = await Promise.all(Array.from({ length: 10 }, () => as()));
    const room = await parisRoom();
    const results = await Promise.all(
      users.map((u) => code(createBooking(db, u, input(room.id), NOW))),
    );
    expect(results.filter((r) => r === 'none')).toHaveLength(1);
    expect(results.filter((r) => r === 'conflict')).toHaveLength(9);
    expect(await rows("select 1 from bookings where status = 'confirmed'")).toHaveLength(1);
    expect(await rows('select 1 from notification_outbox')).toHaveLength(1);
  });

  it('lets overlapping slots race: the winners never overlap', async () => {
    const users = await Promise.all(Array.from({ length: 8 }, () => as()));
    const room = await parisRoom();
    const slots = [
      '09:00-10:00',
      '09:30-10:30',
      '10:00-11:00',
      '10:30-11:30',
      '09:15-09:45',
      '11:00-12:00',
      '09:00-09:30',
      '10:45-11:15',
    ];
    await Promise.all(
      users.map((u, i) => {
        const [startTime, endTime] = slots[i]!.split('-');
        return code(createBooking(db, u, input(room.id, { startTime, endTime }), NOW));
      }),
    );
    const overlapping = await rows(
      "select 1 from bookings a join bookings b on a.id < b.id and a.room_id = b.room_id and a.period && b.period where a.status = 'confirmed' and b.status = 'confirmed'",
    );
    expect(overlapping).toHaveLength(0);
  });

  it('lets exactly one of two bookings moved into the same free slot win', async () => {
    const [a, b] = [await as(), await as()];
    const room = await parisRoom();
    const first = await createBooking(
      db,
      a,
      input(room.id, { startTime: '14:00', endTime: '15:00' }),
      NOW,
    );
    const second = await createBooking(
      db,
      b,
      input(room.id, { startTime: '16:00', endTime: '17:00' }),
      NOW,
    );
    const target = { startTime: '11:00', endTime: '12:00' };
    const results = await Promise.all([
      code(updateBooking(db, a, { id: first.id, ...input(room.id, target) }, NOW)),
      code(updateBooking(db, b, { id: second.id, ...input(room.id, target) }, NOW)),
    ]);
    expect(results.sort()).toEqual(['conflict', 'none']);
  });
});

describe('updateBooking', () => {
  it('lets the owner edit, notifies and audits', async () => {
    const user = await as();
    const room = await parisRoom();
    const { id } = await createBooking(db, user, input(room.id), NOW);
    await updateBooking(
      db,
      user,
      {
        id,
        ...input(room.id, { title: 'Moved', startTime: '14:00', endTime: '15:30', attendees: 6 }),
      },
      NOW,
    );
    const [b] = await rows(
      "select title, attendees_count, lower(period) at time zone 'utc' as s from bookings where id = $1",
      [id],
    );
    expect(b).toMatchObject({ title: 'Moved', attendees_count: 6 });
    expect(b.s.toISOString()).toBe('2026-01-13T13:00:00.000Z');
    expect(
      (await rows('select type from notification_outbox order by run_at, type'))
        .map((r) => r.type)
        .sort(),
    ).toEqual(['booking.confirmed', 'booking.updated']);
    expect((await rows('select action, entity, actor_id from audit_log'))[0]).toMatchObject({
      action: 'booking.updated',
      entity: 'booking',
      actor_id: user.id,
    });
  });

  it('keeps the same slot editable (a booking does not conflict with itself)', async () => {
    const user = await as();
    const room = await parisRoom();
    const { id } = await createBooking(db, user, input(room.id), NOW);
    expect(
      await code(updateBooking(db, user, { id, ...input(room.id, { title: 'Renamed' }) }, NOW)),
    ).toBe('none');
  });

  it('follows the policy: not others bookings, but managers and admins yes', async () => {
    const [owner, other, manager] = [await as(), await as(), await as('manager')];
    const room = await parisRoom();
    const { id } = await createBooking(db, owner, input(room.id), NOW);
    expect(await code(updateBooking(db, other, { id, ...input(room.id) }, NOW))).toBe('forbidden');
    expect(
      await code(
        updateBooking(db, manager, { id, ...input(room.id, { title: 'By manager' }) }, NOW),
      ),
    ).toBe('none');
    // the notification goes to the owner, not the manager
    const outbox = await rows(
      "select recipient_id from notification_outbox where type = 'booking.updated'",
    );
    expect(outbox[0].recipient_id).toBe(owner.id);
  });

  it('rechecks the actor on fresh data', async () => {
    const [owner, manager] = [await as(), await as('manager')];
    const room = await parisRoom();
    const { id } = await createBooking(db, owner, input(room.id), NOW);
    await pool.query("update users set role = 'user' where id = $1", [manager.id]);
    expect(await code(updateBooking(db, manager, { id, ...input(room.id) }, NOW))).toBe(
      'forbidden',
    );
  });

  it('refuses finished and cancelled bookings', async () => {
    const user = await as();
    const room = await parisRoom();
    const { id } = await createBooking(db, user, input(room.id), NOW);
    const later = new Date('2026-01-13T10:00:00Z');
    expect(await code(updateBooking(db, user, { id, ...input(room.id) }, later))).toBe('past');
    await cancelBooking(db, user, { id }, NOW);
    expect(await code(updateBooking(db, user, { id, ...input(room.id) }, NOW))).toBe('cancelled');
  });

  it('refuses a move into another booking, and revalidates the rules', async () => {
    const user = await as();
    const room = await parisRoom();
    await createBooking(db, user, input(room.id), NOW);
    const { id } = await createBooking(
      db,
      user,
      input(room.id, { startTime: '11:00', endTime: '12:00' }),
      NOW,
    );
    expect(
      await code(
        updateBooking(
          db,
          user,
          { id, ...input(room.id, { startTime: '09:30', endTime: '10:30' }) },
          NOW,
        ),
      ),
    ).toBe('conflict');
    expect(
      await code(
        updateBooking(
          db,
          user,
          { id, ...input(room.id, { endTime: '16:30', startTime: '11:00' }) },
          NOW,
        ),
      ),
    ).toBe('rules');
    const [b] = await rows(
      "select lower(period) at time zone 'utc' as s from bookings where id = $1",
      [id],
    );
    expect(b.s.toISOString()).toBe('2026-01-13T10:00:00.000Z');
  });

  it('can move a booking to another room', async () => {
    const user = await as();
    const [r1, r2] = [await parisRoom(), await parisRoom()];
    const { id } = await createBooking(db, user, input(r1.id), NOW);
    await updateBooking(db, user, { id, ...input(r2.id) }, NOW);
    expect((await rows('select room_id from bookings where id = $1', [id]))[0].room_id).toBe(r2.id);
  });
});

describe('cancelBooking', () => {
  it('cancels, frees the slot, notifies the owner and audits', async () => {
    const [owner, other] = [await as(), await as()];
    const room = await parisRoom();
    const { id } = await createBooking(db, owner, input(room.id), NOW);
    await cancelBooking(db, owner, { id }, NOW);
    expect((await rows('select status from bookings where id = $1', [id]))[0].status).toBe(
      'cancelled',
    );
    expect(
      await rows("select 1 from notification_outbox where type = 'booking.cancelled'"),
    ).toHaveLength(1);
    expect(
      (await rows("select details from audit_log where action = 'booking.cancelled'"))[0].details,
    ).toEqual({ byOwner: true });
    expect(await code(createBooking(db, other, input(room.id), NOW))).toBe('none');
  });

  it('lets a manager cancel anyone, but not a plain user', async () => {
    const [owner, other, manager] = [await as(), await as(), await as('manager')];
    const room = await parisRoom();
    const { id } = await createBooking(db, owner, input(room.id), NOW);
    expect(await code(cancelBooking(db, other, { id }, NOW))).toBe('forbidden');
    await cancelBooking(db, manager, { id }, NOW);
    expect(
      (await rows("select details from audit_log where action = 'booking.cancelled'"))[0].details,
    ).toEqual({ byOwner: false });
    const cancelled = await rows(
      "select recipient_id from notification_outbox where type = 'booking.cancelled'",
    );
    expect(cancelled[0].recipient_id).toBe(owner.id);
  });

  it('refuses a second cancellation, a finished booking and unknown ids', async () => {
    const user = await as();
    const room = await parisRoom();
    const { id } = await createBooking(db, user, input(room.id), NOW);
    expect(await code(cancelBooking(db, user, { id }, new Date('2026-01-13T10:00:00Z')))).toBe(
      'past',
    );
    await cancelBooking(db, user, { id }, NOW);
    expect(await code(cancelBooking(db, user, { id }, NOW))).toBe('cancelled');
    expect(
      await code(cancelBooking(db, user, { id: '00000000-0000-4000-8000-000000000000' }, NOW)),
    ).toBe('not_found');
    expect(await code(cancelBooking(db, user, { id: 'nope' }, NOW))).toBe('invalid_input');
  });
});

describe('getBookingForEdit and listMyBookings', () => {
  it('returns local form values and refuses strangers', async () => {
    const [owner, other] = [await as(), await as()];
    const room = await parisRoom();
    const { id } = await createBooking(db, owner, input(room.id, { description: 'Agenda' }), NOW);
    expect(await getBookingForEdit(db, owner, { id }, NOW)).toMatchObject({
      date: '2026-01-13',
      startTime: '09:00',
      endTime: '10:00',
      title: 'Weekly sync',
      description: 'Agenda',
      attendees: 4,
      editable: true,
    });
    expect(await code(getBookingForEdit(db, other, { id }, NOW))).toBe('forbidden');
    expect(
      (await getBookingForEdit(db, owner, { id }, new Date('2026-01-14T00:00:00Z'))).editable,
    ).toBe(false);
  });

  it('lists upcoming (soonest first) and past (latest first), without cancelled ones', async () => {
    const user = await as();
    const room = await parisRoom();
    const day = (d: string) => input(room.id, { date: d });
    const a = await createBooking(db, user, day('2026-01-15'), NOW);
    await createBooking(db, user, day('2026-01-13'), NOW);
    const c = await createBooking(db, user, day('2026-01-14'), NOW);
    await cancelBooking(db, user, { id: c.id }, NOW);
    expect(a.id).toBeTruthy();
    const later = new Date('2026-01-20T08:00:00Z');
    const mine = await listMyBookings(db, user, new Date('2026-01-14T12:00:00Z'));
    expect(mine.upcoming.map((b) => b.start.toISOString().slice(0, 10))).toEqual(['2026-01-15']);
    expect(mine.past.map((b) => b.start.toISOString().slice(0, 10))).toEqual(['2026-01-13']);
    expect((await listMyBookings(db, user, later)).upcoming).toHaveLength(0);
    expect(mine.upcoming[0]).toMatchObject({ roomName: room.name });
  });
});
