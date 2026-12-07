import { localMinutes } from '@/lib/dates';

export type Placement = { topPct: number; heightPct: number };

/** Smallest height shown, so a 5-minute booking stays visible and clickable. */
const MIN_HEIGHT_PCT = 2;

/**
 * Where a booking sits in a day column, as percentages of the visible window.
 * Minutes are counted on the local wall clock, so the column stays correct on DST days.
 * Returns null when the booking does not touch the visible window.
 */
export function placeInDay(
  booking: { start: Date; end: Date },
  day: { start: Date; end: Date },
  window: { fromMinute: number; toMinute: number },
  timeZone: string,
): Placement | null {
  if (booking.end <= day.start || booking.start >= day.end) return null;
  const startMinute = booking.start <= day.start ? 0 : localMinutes(booking.start, timeZone);
  // A booking that runs to the end of the day (or past it) ends at 24:00.
  const endMinute = booking.end >= day.end ? 24 * 60 : localMinutes(booking.end, timeZone);

  const from = Math.max(startMinute, window.fromMinute);
  const to = Math.min(endMinute, window.toMinute);
  if (to <= from) return null;

  const span = window.toMinute - window.fromMinute;
  return {
    topPct: ((from - window.fromMinute) / span) * 100,
    heightPct: Math.max(((to - from) / span) * 100, MIN_HEIGHT_PCT),
  };
}

/**
 * The hours a planning shows: from the earliest opening to the latest closing of the rooms
 * (whole hours), or a working day when there is no room.
 */
export function visibleWindow(rooms: { openFrom: string; openTo: string }[]): {
  fromMinute: number;
  toMinute: number;
} {
  if (rooms.length === 0) return { fromMinute: 8 * 60, toMinute: 19 * 60 };
  const minutes = (t: string) => {
    const [h = '0', m = '0'] = t.split(':');
    return Number(h) * 60 + Number(m);
  };
  const from = Math.min(...rooms.map((r) => minutes(r.openFrom)));
  const to = Math.max(...rooms.map((r) => minutes(r.openTo)));
  return {
    fromMinute: Math.floor(from / 60) * 60,
    toMinute: Math.min(Math.ceil(to / 60) * 60, 24 * 60),
  };
}

/** Where the "now" line goes, or null when now is outside the day or the window. */
export function nowMarker(
  now: Date,
  day: { start: Date; end: Date },
  window: { fromMinute: number; toMinute: number },
  timeZone: string,
): number | null {
  if (now < day.start || now >= day.end) return null;
  const minute = localMinutes(now, timeZone);
  if (minute < window.fromMinute || minute > window.toMinute) return null;
  return ((minute - window.fromMinute) / (window.toMinute - window.fromMinute)) * 100;
}
