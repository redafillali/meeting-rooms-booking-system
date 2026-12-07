import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '@/server/db/client';
import { bookings, notificationOutbox, rooms, sites, users } from '@/server/db/schema';

// The period is a tstzrange. It is written as text and read back as epoch seconds, so no
// range text has to be parsed and the session time zone cannot change the result.
const startAt = sql<number>`extract(epoch from lower(${bookings.period}))::float8`;
const endAt = sql<number>`extract(epoch from upper(${bookings.period}))::float8`;
const toDate = (seconds: number) => new Date(Number(seconds) * 1000);
const range = (start: Date, end: Date) => `[${start.toISOString()},${end.toISOString()})`;
const overlaps = (from: Date, to: Date) =>
  sql`${bookings.period} && tstzrange(${from.toISOString()}::timestamptz, ${to.toISOString()}::timestamptz, '[)')`;

const bookingColumns = {
  id: bookings.id,
  roomId: bookings.roomId,
  ownerId: bookings.ownerId,
  ownerName: users.name,
  seriesId: bookings.seriesId,
  title: bookings.title,
  description: bookings.description,
  attendeesCount: bookings.attendeesCount,
  status: bookings.status,
  s: startAt,
  e: endAt,
};

const withDates = <T extends { s: number; e: number }>({ s, e, ...rest }: T) => ({
  ...rest,
  start: toDate(s),
  end: toDate(e),
});

/** A room with what the booking rules need: its site's time zone, hours and capacity. */
export async function findRoomForBooking(db: Db, roomId: string) {
  const [row] = await db
    .select({
      id: rooms.id,
      name: rooms.name,
      siteId: rooms.siteId,
      active: rooms.active,
      capacity: rooms.capacity,
      openFrom: rooms.openFrom,
      openTo: rooms.openTo,
      rules: rooms.rules,
      timeZone: sites.timezone,
    })
    .from(rooms)
    .innerJoin(sites, eq(sites.id, rooms.siteId))
    .where(eq(rooms.id, roomId));
  return row;
}

export async function insertBooking(
  db: Db,
  row: {
    roomId: string;
    ownerId: string;
    title: string;
    description: string | null;
    attendeesCount: number;
    start: Date;
    end: Date;
  },
) {
  const { start, end, ...rest } = row;
  const [created] = await db
    .insert(bookings)
    .values({ ...rest, period: range(start, end) })
    .returning({ id: bookings.id });
  return created!;
}

export async function updateBooking(
  db: Db,
  id: string,
  row: {
    roomId: string;
    title: string;
    description: string | null;
    attendeesCount: number;
    start: Date;
    end: Date;
  },
) {
  const { start, end, ...rest } = row;
  await db
    .update(bookings)
    .set({ ...rest, period: range(start, end) })
    .where(eq(bookings.id, id));
}

export async function setBookingStatus(db: Db, id: string, status: 'confirmed' | 'cancelled') {
  await db.update(bookings).set({ status }).where(eq(bookings.id, id));
}

export async function findBooking(db: Db, id: string) {
  const [row] = await db
    .select(bookingColumns)
    .from(bookings)
    .innerJoin(users, eq(users.id, bookings.ownerId))
    .where(eq(bookings.id, id));
  return row && withDates(row);
}

/** Confirmed bookings that touch [from, to) in the given rooms, for the planning grids. */
export async function listBookingsBetween(db: Db, roomIds: string[], from: Date, to: Date) {
  if (roomIds.length === 0) return [];
  const rows = await db
    .select(bookingColumns)
    .from(bookings)
    .innerJoin(users, eq(users.id, bookings.ownerId))
    .where(
      and(inArray(bookings.roomId, roomIds), eq(bookings.status, 'confirmed'), overlaps(from, to)),
    )
    .orderBy(asc(startAt));
  return rows.map(withDates);
}

/** A user's confirmed bookings: upcoming ones soonest first, past ones latest first. */
export async function listBookingsOfOwner(
  db: Db,
  ownerId: string,
  now: Date,
  scope: 'upcoming' | 'past',
  limit: number,
) {
  const upcoming = scope === 'upcoming';
  const rows = await db
    .select({ ...bookingColumns, roomName: rooms.name })
    .from(bookings)
    .innerJoin(users, eq(users.id, bookings.ownerId))
    .innerJoin(rooms, eq(rooms.id, bookings.roomId))
    .where(
      and(
        eq(bookings.ownerId, ownerId),
        eq(bookings.status, 'confirmed'),
        upcoming
          ? sql`upper(${bookings.period}) > ${now.toISOString()}::timestamptz`
          : sql`upper(${bookings.period}) <= ${now.toISOString()}::timestamptz`,
      ),
    )
    .orderBy(upcoming ? asc(startAt) : desc(startAt))
    .limit(limit);
  return rows.map(withDates);
}

/** Queued for the mail job (phase 7); written in the same transaction as the change. */
export async function insertOutbox(
  db: Db,
  row: { type: string; recipientId: string; payload: Record<string, unknown> },
) {
  await db.insert(notificationOutbox).values(row);
}
