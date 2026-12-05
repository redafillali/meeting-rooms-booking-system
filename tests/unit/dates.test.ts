import { describe, expect, it } from 'vitest';
import {
  durationMinutes,
  localMinutes,
  localToUtc,
  periodsOverlap,
  startOfLocalDay,
  timeToMinutes,
  utcToLocal,
} from '@/lib/dates';

const PARIS = 'Europe/Paris';
const at = (iso: string) => new Date(iso);

describe('localToUtc / utcToLocal', () => {
  it('converts winter and summer offsets', () => {
    expect(
      localToUtc({ year: 2026, month: 1, day: 15, hour: 9, minute: 0 }, PARIS).toISOString(),
    ).toBe('2026-01-15T08:00:00.000Z');
    expect(
      localToUtc({ year: 2026, month: 7, day: 15, hour: 9, minute: 0 }, PARIS).toISOString(),
    ).toBe('2026-07-15T07:00:00.000Z');
  });

  it('moves a wall time skipped by the spring DST gap forward', () => {
    // 2026-03-29 02:30 does not exist in Paris.
    const d = localToUtc({ year: 2026, month: 3, day: 29, hour: 2, minute: 30 }, PARIS);
    expect(utcToLocal(d, PARIS).hour).toBe(3);
  });

  it('round-trips and reports the weekday', () => {
    const l = utcToLocal(at('2026-06-02T23:30:00Z'), 'Africa/Casablanca');
    expect(l).toMatchObject({ day: 3, weekday: 3 });
    expect(localToUtc(l, 'Africa/Casablanca').toISOString()).toBe('2026-06-02T23:30:00.000Z');
  });
});

describe('startOfLocalDay', () => {
  it('has 23 hours on the spring DST day', () => {
    const start = startOfLocalDay(at('2026-03-29T12:00:00Z'), PARIS);
    const next = startOfLocalDay(at('2026-03-30T12:00:00Z'), PARIS);
    expect(durationMinutes({ start, end: next })).toBe(23 * 60);
  });
});

describe('periods', () => {
  const p = (s: string, e: string) => ({ start: at(s), end: at(e) });
  it.each([
    [
      'overlap',
      '2026-01-01T09:00Z',
      '2026-01-01T10:00Z',
      '2026-01-01T09:30Z',
      '2026-01-01T11:00Z',
      true,
    ],
    [
      'back to back',
      '2026-01-01T09:00Z',
      '2026-01-01T10:00Z',
      '2026-01-01T10:00Z',
      '2026-01-01T11:00Z',
      false,
    ],
    [
      'contained',
      '2026-01-01T09:00Z',
      '2026-01-01T12:00Z',
      '2026-01-01T10:00Z',
      '2026-01-01T11:00Z',
      true,
    ],
    [
      'disjoint',
      '2026-01-01T09:00Z',
      '2026-01-01T10:00Z',
      '2026-01-01T12:00Z',
      '2026-01-01T13:00Z',
      false,
    ],
  ])('%s', (_n, a1, a2, b1, b2, expected) => {
    expect(periodsOverlap(p(a1, a2), p(b1, b2))).toBe(expected);
    expect(periodsOverlap(p(b1, b2), p(a1, a2))).toBe(expected);
  });

  it('parses times and local minutes', () => {
    expect(timeToMinutes('08:30:00')).toBe(510);
    expect(localMinutes(at('2026-01-15T08:00:00Z'), PARIS)).toBe(540);
  });
});
