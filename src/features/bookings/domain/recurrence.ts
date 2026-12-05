import { RRule, type Weekday } from 'rrule';
import { localToUtc, type LocalParts, type Period } from '@/lib/dates';

export const RECURRENCE_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;
const FREQ = { daily: RRule.DAILY, weekly: RRule.WEEKLY, monthly: RRule.MONTHLY } as const;
const WEEKDAYS: Record<string, Weekday> = {
  MO: RRule.MO,
  TU: RRule.TU,
  WE: RRule.WE,
  TH: RRule.TH,
  FR: RRule.FR,
  SA: RRule.SA,
  SU: RRule.SU,
};

/** Hard cap so a bad rule can never expand without bound. */
export const MAX_OCCURRENCES = 500;

export type RecurrenceInput = {
  frequency: (typeof RECURRENCE_FREQUENCIES)[number];
  interval?: number;
  weekdays?: (keyof typeof WEEKDAYS)[];
  /** Last allowed local date, "YYYY-MM-DD" (inclusive). */
  until?: string;
  count?: number;
};

/** Serializes a recurrence to an RFC 5545 RRULE string (no DTSTART: it lives on the series). */
export function buildRule(r: RecurrenceInput): string {
  if (r.until === undefined && r.count === undefined) {
    throw new Error('a recurrence needs until or count');
  }
  const rule = new RRule({
    freq: FREQ[r.frequency],
    interval: r.interval ?? 1,
    ...(r.weekdays ? { byweekday: r.weekdays.map((d) => WEEKDAYS[d]!) } : {}),
    ...(r.count !== undefined ? { count: r.count } : {}),
    ...(r.until !== undefined ? { until: floating(parseDate(r.until, 23, 59)) } : {}),
  });
  return rule.toString().replace(/^RRULE:/, '');
}

function parseDate(ymd: string, hour = 0, minute = 0): LocalParts {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) throw new Error(`invalid date: ${ymd}`);
  return { year: +m[1]!, month: +m[2]!, day: +m[3]!, hour, minute };
}

/** Wall-clock parts as a UTC Date: rrule then does calendar maths with no zone or DST. */
function floating(p: LocalParts): Date {
  return new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute));
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Expands a series into UTC periods. The rule runs on local wall-clock time, so
 * "every Monday 09:00" stays at 09:00 local across DST changes.
 */
export function expandSeries(input: {
  rule: string;
  start: LocalParts;
  durationMinutes: number;
  timeZone: string;
  /** Local dates ("YYYY-MM-DD") removed from the series. */
  exceptions?: string[];
  /** Last local date to materialize, "YYYY-MM-DD" (inclusive). */
  horizon: string;
}): Period[] {
  const dtstart = floating(input.start);
  const parsed = RRule.parseString(input.rule);
  const rule = new RRule({ ...parsed, dtstart });
  const horizon = floating({ ...parseDate(input.horizon), hour: 23, minute: 59 });
  const skip = new Set(input.exceptions ?? []);

  return rule
    .between(dtstart, horizon, true)
    .slice(0, MAX_OCCURRENCES)
    .filter((d) => !skip.has(ymd(d)))
    .map((d) => {
      const start = localToUtc(
        {
          year: d.getUTCFullYear(),
          month: d.getUTCMonth() + 1,
          day: d.getUTCDate(),
          hour: d.getUTCHours(),
          minute: d.getUTCMinutes(),
        },
        input.timeZone,
      );
      return { start, end: new Date(start.getTime() + input.durationMinutes * 60_000) };
    });
}
