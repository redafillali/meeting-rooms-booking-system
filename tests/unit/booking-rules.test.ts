import { describe, expect, it } from 'vitest';
import { checkBooking, findConflicts, type RoomForBooking } from '@/features/bookings/domain/rules';

const room: RoomForBooking = {
  timeZone: 'Europe/Paris',
  openFrom: '08:00',
  openTo: '19:00',
  capacity: 8,
  rules: {
    minDurationMinutes: 15,
    maxDurationMinutes: 240,
    minNoticeMinutes: 30,
    maxAdvanceDays: 90,
  },
};
const now = new Date('2026-01-12T07:00:00Z'); // 08:00 Paris
const p = (s: string, e: string) => ({ start: new Date(s), end: new Date(e) });
// Paris is UTC+1 in January, so 09:00-10:00 local is 08:00-09:00Z.
const ok = p('2026-01-13T08:00:00Z', '2026-01-13T09:00:00Z');
const run = (period = ok, attendees = 4, r = room) =>
  checkBooking({ period, attendees, room: r, now });

describe('checkBooking', () => {
  it('accepts a valid booking', () => expect(run()).toEqual([]));

  it.each([
    ['end before start', p('2026-01-13T09:00:00Z', '2026-01-13T08:00:00Z'), ['invalid_period']],
    ['zero length', p('2026-01-13T09:00:00Z', '2026-01-13T09:00:00Z'), ['invalid_period']],
    ['too short', p('2026-01-13T08:00:00Z', '2026-01-13T08:10:00Z'), ['too_short']],
    ['too long', p('2026-01-13T08:00:00Z', '2026-01-13T12:30:00Z'), ['too_long']],
    [
      'starts before opening',
      p('2026-01-13T06:30:00Z', '2026-01-13T08:00:00Z'),
      ['outside_opening_hours'],
    ],
    [
      'ends after closing',
      p('2026-01-13T17:30:00Z', '2026-01-13T18:30:00Z'),
      ['outside_opening_hours'],
    ],
    [
      'crosses midnight',
      p('2026-01-13T21:00:00Z', '2026-01-13T23:30:00Z'),
      ['outside_opening_hours'],
    ],
    ['not enough notice', p('2026-01-12T07:10:00Z', '2026-01-12T08:00:00Z'), ['too_soon']],
    ['too far ahead', p('2026-06-01T08:00:00Z', '2026-06-01T09:00:00Z'), ['too_far_ahead']],
  ])('%s', (_n, period, expected) => expect(run(period)).toEqual(expected));

  it('allows ending exactly at closing time and starting at opening time', () => {
    expect(run(p('2026-01-13T07:00:00Z', '2026-01-13T08:00:00Z'))).toEqual([]);
    expect(run(p('2026-01-13T17:00:00Z', '2026-01-13T18:00:00Z'))).toEqual([]);
  });

  it('flags attendees above capacity, and allows exactly capacity', () => {
    expect(run(ok, 9)).toEqual(['over_capacity']);
    expect(run(ok, 8)).toEqual([]);
  });

  it('uses the room zone across DST (summer offset is UTC+2)', () => {
    // 2026-07-14 08:00 local = 06:00Z, a valid opening-time start.
    const summer = checkBooking({
      period: p('2026-07-14T06:00:00Z', '2026-07-14T07:00:00Z'),
      attendees: 1,
      room,
      now: new Date('2026-07-01T00:00:00Z'),
    });
    expect(summer).toEqual([]);
  });

  it('reports several violations at once', () => {
    expect(run(p('2026-01-13T08:00:00Z', '2026-01-13T13:00:00Z'), 20)).toEqual([
      'too_long',
      'over_capacity',
    ]);
  });

  it('allows an overnight room that closes at 24:00', () => {
    const late = { ...room, openTo: '24:00' };
    expect(run(p('2026-01-13T21:00:00Z', '2026-01-13T23:00:00Z'), 1, late)).toEqual([]);
  });
});

describe('findConflicts', () => {
  const existing = [
    { id: 'a', period: ok },
    { id: 'b', period: p('2026-01-13T09:00:00Z', '2026-01-13T10:00:00Z') },
  ];
  it('ignores back-to-back and flags real overlaps', () => {
    expect(
      findConflicts(p('2026-01-13T08:30:00Z', '2026-01-13T09:00:00Z'), existing).map((e) => e.id),
    ).toEqual(['a']);
    expect(findConflicts(p('2026-01-13T10:00:00Z', '2026-01-13T11:00:00Z'), existing)).toEqual([]);
  });
});
