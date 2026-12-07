import { roomRulesSchema } from '@/features/rooms';
import { loadActor } from '@/features/users';
import { addDays, localToUtc, utcToLocal } from '@/lib/dates';
import { idSchema } from '@/lib/schemas';
import type { Db } from '@/server/db/client';
import { insertAudit } from '@/server/audit';
import { can, canCancelBooking, canUpdateBooking, type Actor } from '@/server/policies';
import { checkBooking, type BookingViolation } from './domain/rules';
import * as repo from './repository';
import { bookingSchema } from './schemas';

export class BookingError extends Error {
  constructor(
    readonly code:
      | 'forbidden'
      | 'invalid_input'
      | 'not_found'
      | 'room_inactive'
      | 'rules'
      | 'conflict'
      | 'cancelled'
      | 'past',
    /** Which booking rules were broken, when code is "rules". */
    readonly violations: BookingViolation[] = [],
  ) {
    super(code);
  }
}

const parse = <T>(
  schema: { safeParse: (v: unknown) => { success: boolean; data?: T } },
  value: unknown,
) => {
  const r = schema.safeParse(value);
  if (!r.success) throw new BookingError('invalid_input');
  return r.data as T;
};

/** The actor came from an earlier session read: check again on fresh data, inside the work. */
async function stillAllowed(db: Db, actor: Actor, check: (a: Actor) => boolean) {
  const current = await loadActor(db, actor.id);
  if (!current || !check(current)) throw new BookingError('forbidden');
}

/** The database exclusion constraint is the last line of defense against double booking. */
const isConflict = (e: unknown) => (e as { cause?: { code?: string } }).cause?.code === '23P01';

type Room = NonNullable<Awaited<ReturnType<typeof repo.findRoomForBooking>>>;

/** Local date and times in the room's zone become a UTC period, then pass the booking rules. */
function periodFor(
  data: { date: string; startTime: string; endTime: string },
  room: Room,
  attendees: number,
  now: Date,
) {
  const at = (date: string, time: string) => {
    const [year, month, day] = date.split('-').map(Number) as [number, number, number];
    const [hour, minute] = time.split(':').map(Number) as [number, number];
    return localToUtc({ year, month, day, hour, minute }, room.timeZone);
  };
  const start = at(data.date, data.startTime);
  // "24:00" means midnight at the end of the booking day.
  const end =
    data.endTime === '24:00' ? at(addDays(data.date, 1), '00:00') : at(data.date, data.endTime);

  if (!room.active) throw new BookingError('room_inactive');
  const violations = checkBooking({
    period: { start, end },
    attendees,
    room: {
      timeZone: room.timeZone,
      openFrom: room.openFrom.slice(0, 5),
      openTo: room.openTo.slice(0, 5),
      capacity: room.capacity,
      rules: roomRulesSchema.parse(room.rules ?? {}),
    },
    now,
  });
  if (violations.length > 0) throw new BookingError('rules', violations);
  return { start, end };
}

const payload = (
  booking: { id: string },
  room: Room,
  title: string,
  p: { start: Date; end: Date },
) => ({
  bookingId: booking.id,
  roomName: room.name,
  title,
  start: p.start.toISOString(),
  end: p.end.toISOString(),
  timeZone: room.timeZone,
});

export async function createBooking(
  db: Db,
  actor: Actor,
  input: unknown,
  now = new Date(),
): Promise<{ id: string }> {
  if (!can(actor, 'bookings:create')) throw new BookingError('forbidden');
  const data = parse(bookingSchema, input);
  try {
    return await db.transaction(async (tx) => {
      const t = tx as unknown as Db;
      await stillAllowed(t, actor, (a) => can(a, 'bookings:create'));
      const room = await repo.findRoomForBooking(t, data.roomId);
      if (!room) throw new BookingError('not_found');
      const period = periodFor(data, room, data.attendees, now);
      const created = await repo.insertBooking(t, {
        roomId: room.id,
        ownerId: actor.id,
        title: data.title,
        description: data.description,
        attendeesCount: data.attendees,
        ...period,
      });
      await repo.insertOutbox(t, {
        type: 'booking.confirmed',
        recipientId: actor.id,
        payload: payload(created, room, data.title, period),
      });
      return created;
    });
  } catch (e) {
    if (isConflict(e)) throw new BookingError('conflict');
    throw e;
  }
}

/** Loads a booking the actor may still change, or explains why not. */
async function changeable(
  t: Db,
  actor: Actor,
  id: string,
  check: (a: Actor, booking: { ownerId: string }) => boolean,
  now: Date,
) {
  const booking = await repo.findBooking(t, id);
  if (!booking) throw new BookingError('not_found');
  await stillAllowed(t, actor, (a) => check(a, booking));
  if (booking.status === 'cancelled') throw new BookingError('cancelled');
  if (booking.end <= now) throw new BookingError('past');
  return booking;
}

export async function updateBooking(
  db: Db,
  actor: Actor,
  input: unknown,
  now = new Date(),
): Promise<void> {
  const { id } = parse(idSchema, input);
  const data = parse(bookingSchema, input);
  try {
    await db.transaction(async (tx) => {
      const t = tx as unknown as Db;
      const booking = await changeable(t, actor, id, canUpdateBooking, now);
      const room = await repo.findRoomForBooking(t, data.roomId);
      if (!room) throw new BookingError('not_found');
      const period = periodFor(data, room, data.attendees, now);
      await repo.updateBooking(t, id, {
        roomId: room.id,
        title: data.title,
        description: data.description,
        attendeesCount: data.attendees,
        ...period,
      });
      await repo.insertOutbox(t, {
        type: 'booking.updated',
        recipientId: booking.ownerId,
        payload: payload({ id }, room, data.title, period),
      });
      await insertAudit(t, {
        actorId: actor.id,
        action: 'booking.updated',
        entity: 'booking',
        entityId: id,
        details: {
          roomId: room.id,
          start: period.start.toISOString(),
          end: period.end.toISOString(),
        },
      });
    });
  } catch (e) {
    if (isConflict(e)) throw new BookingError('conflict');
    throw e;
  }
}

export async function cancelBooking(
  db: Db,
  actor: Actor,
  input: unknown,
  now = new Date(),
): Promise<void> {
  const { id } = parse(idSchema, input);
  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const booking = await changeable(t, actor, id, canCancelBooking, now);
    const room = await repo.findRoomForBooking(t, booking.roomId);
    await repo.setBookingStatus(t, id, 'cancelled');
    await repo.insertOutbox(t, {
      type: 'booking.cancelled',
      recipientId: booking.ownerId,
      payload: room
        ? payload(booking, room, booking.title, booking)
        : { bookingId: id, title: booking.title },
    });
    await insertAudit(t, {
      actorId: actor.id,
      action: 'booking.cancelled',
      entity: 'booking',
      entityId: id,
      details: { byOwner: booking.ownerId === actor.id },
    });
  });
}

/** A booking in the form's own terms (local date and times), only for someone who may edit it. */
export async function getBookingForEdit(db: Db, actor: Actor, input: unknown, now = new Date()) {
  const { id } = parse(idSchema, input);
  const booking = await repo.findBooking(db, id);
  if (!booking) throw new BookingError('not_found');
  if (!canUpdateBooking(actor, booking)) throw new BookingError('forbidden');
  const room = await repo.findRoomForBooking(db, booking.roomId);
  if (!room) throw new BookingError('not_found');

  const pad = (n: number) => String(n).padStart(2, '0');
  const s = utcToLocal(booking.start, room.timeZone);
  const e = utcToLocal(booking.end, room.timeZone);
  return {
    id,
    roomId: booking.roomId,
    date: `${s.year}-${pad(s.month)}-${pad(s.day)}`,
    startTime: `${pad(s.hour)}:${pad(s.minute)}`,
    // A booking ending at midnight is shown as 24:00 of its own day, so it can be saved again.
    endTime:
      e.day !== s.day && e.hour === 0 && e.minute === 0
        ? '24:00'
        : `${pad(e.hour)}:${pad(e.minute)}`,
    title: booking.title,
    description: booking.description,
    attendees: booking.attendeesCount,
    ownerName: booking.ownerName,
    status: booking.status,
    /** A finished or cancelled booking is shown but cannot be changed. */
    editable: booking.status === 'confirmed' && booking.end > now,
  };
}

export async function listMyBookings(db: Db, actor: Actor, now = new Date()) {
  const [upcoming, past] = await Promise.all([
    repo.listBookingsOfOwner(db, actor.id, now, 'upcoming', 100),
    repo.listBookingsOfOwner(db, actor.id, now, 'past', 20),
  ]);
  return { upcoming, past };
}
