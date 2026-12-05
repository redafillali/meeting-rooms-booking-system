import { TZDate } from '@date-fns/tz';

/** Half-open UTC interval [start, end). */
export type Period = { start: Date; end: Date };

export type LocalParts = { year: number; month: number; day: number; hour: number; minute: number };

/** Wall-clock time in an IANA zone to a UTC instant. A time skipped by DST moves forward. */
export function localToUtc(p: LocalParts, timeZone: string): Date {
  return new Date(new TZDate(p.year, p.month - 1, p.day, p.hour, p.minute, 0, timeZone).getTime());
}

/** UTC instant to the wall-clock parts seen in an IANA zone. */
export function utcToLocal(date: Date, timeZone: string): LocalParts & { weekday: number } {
  const z = new TZDate(date.getTime(), timeZone);
  return {
    year: z.getFullYear(),
    month: z.getMonth() + 1,
    day: z.getDate(),
    hour: z.getHours(),
    minute: z.getMinutes(),
    weekday: z.getDay(),
  };
}

/** Start of the local calendar day containing `date`, as a UTC instant. */
export function startOfLocalDay(date: Date, timeZone: string): Date {
  const l = utcToLocal(date, timeZone);
  return localToUtc({ ...l, hour: 0, minute: 0 }, timeZone);
}

export function periodsOverlap(a: Period, b: Period): boolean {
  return a.start < b.end && b.start < a.end;
}

export function durationMinutes(p: Period): number {
  return (p.end.getTime() - p.start.getTime()) / 60_000;
}

/** "HH:MM" or "HH:MM:SS" to minutes since midnight. */
export function timeToMinutes(time: string): number {
  const [h = '0', m = '0'] = time.split(':');
  return Number(h) * 60 + Number(m);
}

/** Minutes since local midnight of an instant in a zone. */
export function localMinutes(date: Date, timeZone: string): number {
  const l = utcToLocal(date, timeZone);
  return l.hour * 60 + l.minute;
}
