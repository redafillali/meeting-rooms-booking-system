import { describe, expect, it } from 'vitest';
import { buildRule, expandSeries, MAX_OCCURRENCES } from '@/features/bookings/domain/recurrence';

const PARIS = 'Europe/Paris';
const start = { year: 2026, month: 3, day: 23, hour: 9, minute: 0 }; // Monday
const iso = (ps: { start: Date }[]) => ps.map((p) => p.start.toISOString());

describe('buildRule', () => {
  it('builds weekly rules and requires an end', () => {
    expect(buildRule({ frequency: 'weekly', weekdays: ['MO', 'WE'], count: 4 })).toBe(
      'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE;COUNT=4',
    );
    expect(() => buildRule({ frequency: 'daily' })).toThrow('until or count');
  });
});

describe('expandSeries', () => {
  const base = { start, durationMinutes: 60, timeZone: PARIS, horizon: '2026-05-01' };

  it('keeps the local hour across the spring DST change', () => {
    const rule = buildRule({ frequency: 'weekly', weekdays: ['MO'], count: 3 });
    // Mar 23 (UTC+1) -> 08:00Z; Mar 30 and Apr 6 (UTC+2) -> 07:00Z.
    expect(iso(expandSeries({ ...base, rule }))).toEqual([
      '2026-03-23T08:00:00.000Z',
      '2026-03-30T07:00:00.000Z',
      '2026-04-06T07:00:00.000Z',
    ]);
  });

  it('sets the end from the duration', () => {
    const [first] = expandSeries({ ...base, rule: buildRule({ frequency: 'daily', count: 1 }) });
    expect(first!.end.getTime() - first!.start.getTime()).toBe(3_600_000);
  });

  it('skips exception dates', () => {
    const rule = buildRule({ frequency: 'weekly', weekdays: ['MO'], count: 3 });
    expect(iso(expandSeries({ ...base, rule, exceptions: ['2026-03-30'] }))).toEqual([
      '2026-03-23T08:00:00.000Z',
      '2026-04-06T07:00:00.000Z',
    ]);
  });

  it('stops at the horizon (inclusive) and at until', () => {
    const rule = buildRule({ frequency: 'daily', until: '2026-03-30' });
    expect(expandSeries({ ...base, rule, horizon: '2026-03-25' })).toHaveLength(3);
    expect(expandSeries({ ...base, rule })).toHaveLength(8);
  });

  it('supports intervals and monthly rules', () => {
    const biweekly = buildRule({ frequency: 'weekly', interval: 2, weekdays: ['MO'], count: 3 });
    expect(iso(expandSeries({ ...base, rule: biweekly })).map((s) => s.slice(0, 10))).toEqual([
      '2026-03-23',
      '2026-04-06',
      '2026-04-20',
    ]);
    const monthly = buildRule({ frequency: 'monthly', count: 2 });
    expect(expandSeries({ ...base, rule: monthly, horizon: '2026-12-31' })).toHaveLength(2);
  });

  it('caps runaway rules', () => {
    const rule = buildRule({ frequency: 'daily', count: 5000 });
    expect(expandSeries({ ...base, rule, horizon: '2040-01-01' })).toHaveLength(MAX_OCCURRENCES);
  });

  it('rejects malformed dates', () => {
    const rule = buildRule({ frequency: 'daily', count: 1 });
    expect(() => expandSeries({ ...base, rule, horizon: 'soon' })).toThrow('invalid date');
  });
});
