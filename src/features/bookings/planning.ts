import { z } from 'zod';
import { listRooms, listSites } from '@/features/rooms';
import { addDays, localDayBounds, mondayOf, todayIn } from '@/lib/dates';
import { dateSchema } from '@/lib/schemas';
import type { Db } from '@/server/db/client';
import { canUpdateBooking, type Actor } from '@/server/policies';
import { nowMarker, placeInDay, visibleWindow } from './domain/planning';
import * as repo from './repository';

type Window = { fromMinute: number; toMinute: number };
type Booking = Awaited<ReturnType<typeof repo.listBookingsBetween>>[number];

export type PlacedBooking = {
  id: string;
  title: string;
  ownerName: string;
  start: Date;
  end: Date;
  topPct: number;
  heightPct: number;
  /** Whether the viewer may open it to change or cancel it. */
  editable: boolean;
};

const optional = <T>(schema: z.ZodType<T>, value: unknown): T | undefined => {
  const r = schema.safeParse(value);
  return r.success ? r.data : undefined;
};

function place(
  actor: Actor,
  bookings: Booking[],
  day: { start: Date; end: Date },
  window: Window,
  timeZone: string,
): PlacedBooking[] {
  return bookings.flatMap((b) => {
    const p = placeInDay(b, day, window, timeZone);
    return p
      ? [
          {
            id: b.id,
            title: b.title,
            ownerName: b.ownerName,
            start: b.start,
            end: b.end,
            ...p,
            editable: canUpdateBooking(actor, b),
          },
        ]
      : [];
  });
}

/** Rooms of one site side by side for one local day (P5-1). Links are plain URL parameters. */
export async function dayPlanning(
  db: Db,
  actor: Actor,
  params: { site?: unknown; date?: unknown },
  now = new Date(),
) {
  const [sites, allRooms] = await Promise.all([listSites(db, actor), listRooms(db, actor)]);
  const siteId = optional(z.uuid(), params.site);
  const site = sites.find((s) => s.id === siteId) ?? sites[0] ?? null;
  if (!site) return { sites, site: null };

  const date = optional(dateSchema, params.date) ?? todayIn(site.timezone, now);
  const rooms = allRooms.filter((r) => r.siteId === site.id && r.active);
  const day = localDayBounds(date, site.timezone);
  const window = visibleWindow(rooms);
  const bookings = await repo.listBookingsBetween(
    db,
    rooms.map((r) => r.id),
    day.start,
    day.end,
  );

  return {
    sites,
    site,
    date,
    previous: addDays(date, -1),
    next: addDays(date, 1),
    today: todayIn(site.timezone, now),
    window,
    nowPct: nowMarker(now, day, window, site.timezone),
    rooms: rooms.map((r) => ({
      id: r.id,
      name: r.name,
      capacity: r.capacity,
      bookings: place(
        actor,
        bookings.filter((b) => b.roomId === r.id),
        day,
        window,
        site.timezone,
      ),
    })),
  };
}

/** One room over seven days, Monday to Sunday (P5-2). */
export async function weekPlanning(
  db: Db,
  actor: Actor,
  params: { room?: unknown; date?: unknown },
  now = new Date(),
) {
  const rooms = (await listRooms(db, actor)).filter((r) => r.active);
  const roomId = optional(z.uuid(), params.room);
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0] ?? null;
  if (!room) return { rooms, room: null };

  const timeZone = room.timezone;
  const date = optional(dateSchema, params.date) ?? todayIn(timeZone, now);
  const monday = mondayOf(date);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const bounds = dates.map((d) => localDayBounds(d, timeZone));
  const window = visibleWindow([room]);
  const bookings = await repo.listBookingsBetween(db, [room.id], bounds[0]!.start, bounds[6]!.end);

  return {
    rooms,
    room,
    monday,
    previous: addDays(monday, -7),
    next: addDays(monday, 7),
    today: todayIn(timeZone, now),
    window,
    days: dates.map((d, i) => ({
      date: d,
      nowPct: nowMarker(now, bounds[i]!, window, timeZone),
      bookings: place(actor, bookings, bounds[i]!, window, timeZone),
    })),
  };
}
