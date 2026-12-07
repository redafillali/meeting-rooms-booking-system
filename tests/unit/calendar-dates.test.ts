import { describe, expect, it } from 'vitest';
import { addDays, localDayBounds, mondayOf, todayIn } from '@/lib/dates';
import { dateSchema } from '@/lib/schemas';

describe('addDays / mondayOf', () => {
  it('crosses month and year boundaries and leap days', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it.each([
    ['2026-12-07', '2026-12-07'], // Monday
    ['2026-12-09', '2026-12-07'],
    ['2026-12-13', '2026-12-07'], // Sunday belongs to the week that started on Monday
    ['2026-12-14', '2026-12-14'],
    ['2027-01-01', '2026-12-28'],
  ])('mondayOf(%s) is %s', (date, monday) => expect(mondayOf(date)).toBe(monday));
});

describe('todayIn', () => {
  it('uses the local date of the zone', () => {
    const now = new Date('2026-06-02T23:30:00Z');
    expect(todayIn('UTC', now)).toBe('2026-06-02');
    expect(todayIn('Europe/Paris', now)).toBe('2026-06-03');
    expect(todayIn('America/Los_Angeles', now)).toBe('2026-06-02');
  });
});

describe('localDayBounds', () => {
  it('is 24 hours on an ordinary day', () => {
    const { start, end } = localDayBounds('2026-01-15', 'Europe/Paris');
    expect(start.toISOString()).toBe('2026-01-14T23:00:00.000Z');
    expect((end.getTime() - start.getTime()) / 3_600_000).toBe(24);
  });

  it('is 23 hours when clocks go forward and 25 when they go back', () => {
    const spring = localDayBounds('2026-03-29', 'Europe/Paris');
    expect((spring.end.getTime() - spring.start.getTime()) / 3_600_000).toBe(23);
    const autumn = localDayBounds('2026-10-25', 'Europe/Paris');
    expect((autumn.end.getTime() - autumn.start.getTime()) / 3_600_000).toBe(25);
  });
});

describe('dateSchema', () => {
  it.each([
    ['2026-02-28', true],
    ['2028-02-29', true],
    ['2026-02-30', false],
    ['2026-13-01', false],
    ['26-01-01', false],
    ['2026-1-1', false],
  ])('%s', (value, ok) => expect(dateSchema.safeParse(value).success).toBe(ok));
});
