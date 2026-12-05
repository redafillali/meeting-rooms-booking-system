import {
  durationMinutes,
  localMinutes,
  periodsOverlap,
  timeToMinutes,
  utcToLocal,
  type Period,
} from '@/lib/dates';

export const BOOKING_VIOLATIONS = [
  'invalid_period',
  'too_short',
  'too_long',
  'outside_opening_hours',
  'too_soon',
  'too_far_ahead',
  'over_capacity',
] as const;
export type BookingViolation = (typeof BOOKING_VIOLATIONS)[number];

export type RoomRules = {
  minDurationMinutes: number;
  maxDurationMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
};

export type RoomForBooking = {
  timeZone: string;
  openFrom: string;
  openTo: string;
  capacity: number;
  rules: RoomRules;
};

/** Returns every rule the request breaks; an empty list means it is acceptable. */
export function checkBooking(input: {
  period: Period;
  attendees: number;
  room: RoomForBooking;
  now: Date;
}): BookingViolation[] {
  const { period, attendees, room, now } = input;
  if (!(period.start < period.end)) return ['invalid_period'];

  const out: BookingViolation[] = [];
  const minutes = durationMinutes(period);
  if (minutes < room.rules.minDurationMinutes) out.push('too_short');
  if (minutes > room.rules.maxDurationMinutes) out.push('too_long');

  const startLocal = utcToLocal(period.start, room.timeZone);
  const endLocal = utcToLocal(period.end, room.timeZone);
  const sameDay =
    startLocal.year === endLocal.year &&
    startLocal.month === endLocal.month &&
    startLocal.day === endLocal.day;
  // Ending exactly at local midnight counts as 24:00 of the start day.
  const endsAtMidnight = endLocal.hour === 0 && endLocal.minute === 0 && minutes <= 24 * 60;
  const endMinutes = sameDay
    ? localMinutes(period.end, room.timeZone)
    : endsAtMidnight
      ? 24 * 60
      : Infinity;
  if (
    localMinutes(period.start, room.timeZone) < timeToMinutes(room.openFrom) ||
    endMinutes > timeToMinutes(room.openTo)
  ) {
    out.push('outside_opening_hours');
  }

  const noticeMs = room.rules.minNoticeMinutes * 60_000;
  if (period.start.getTime() - now.getTime() < noticeMs) out.push('too_soon');
  const aheadMs = room.rules.maxAdvanceDays * 86_400_000;
  if (period.start.getTime() - now.getTime() > aheadMs) out.push('too_far_ahead');

  if (attendees > room.capacity) out.push('over_capacity');
  return out;
}

/** Existing periods that collide with the requested one (half-open comparison). */
export function findConflicts<T extends { period: Period }>(period: Period, existing: T[]): T[] {
  return existing.filter((e) => periodsOverlap(period, e.period));
}
