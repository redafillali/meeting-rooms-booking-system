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

// ---- calendar dates as "YYYY-MM-DD" strings, independent of any time zone ----

const ymdToUtc = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const utcToYmd = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(ymd: string, days: number): string {
  const d = ymdToUtc(ymd);
  d.setUTCDate(d.getUTCDate() + days);
  return utcToYmd(d);
}

/** Monday of the week containing the date (weeks start on Monday). */
export function mondayOf(ymd: string): string {
  const weekday = ymdToUtc(ymd).getUTCDay(); // 0 = Sunday
  return addDays(ymd, -((weekday + 6) % 7));
}

/** Today's date as seen in a time zone. */
export function todayIn(timeZone: string, now: Date): string {
  const l = utcToLocal(now, timeZone);
  return `${String(l.year).padStart(4, '0')}-${String(l.month).padStart(2, '0')}-${String(l.day).padStart(2, '0')}`;
}

/** The UTC instants bounding a local calendar day: [start, next day's start). */
export function localDayBounds(ymd: string, timeZone: string): { start: Date; end: Date } {
  const at = (s: string) => {
    const [year, month, day] = s.split('-').map(Number) as [number, number, number];
    return localToUtc({ year, month, day, hour: 0, minute: 0 }, timeZone);
  };
  return { start: at(ymd), end: at(addDays(ymd, 1)) };
}
