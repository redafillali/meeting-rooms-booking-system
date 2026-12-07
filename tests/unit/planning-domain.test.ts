import { describe, expect, it } from 'vitest';
import { nowMarker, placeInDay, visibleWindow } from '@/features/bookings/domain/planning';
import { localDayBounds } from '@/lib/dates';

const TZ = 'Europe/Paris';
const day = localDayBounds('2026-01-15', TZ); // UTC+1: 00:00 local = 23:00Z the day before
const window = { fromMinute: 8 * 60, toMinute: 20 * 60 }; // 08:00-20:00, 720 minutes
const at = (iso: string) => new Date(iso);

describe('placeInDay', () => {
  it('places a booking by its local time', () => {
    // 10:00-11:00 local is 09:00-10:00Z
    const p = placeInDay(
      { start: at('2026-01-15T09:00:00Z'), end: at('2026-01-15T10:00:00Z') },
      day,
      window,
      TZ,
    );
    expect(p!.topPct).toBeCloseTo((120 / 720) * 100);
    expect(p!.heightPct).toBeCloseTo((60 / 720) * 100);
  });

  it('clips to the visible window', () => {
    // 07:00-09:00 local: only 08:00-09:00 shows
    const p = placeInDay(
      { start: at('2026-01-15T06:00:00Z'), end: at('2026-01-15T08:00:00Z') },
      day,
      window,
      TZ,
    );
    expect(p).toMatchObject({ topPct: 0 });
    expect(p!.heightPct).toBeCloseTo((60 / 720) * 100);
  });

  it('returns null outside the window or the day', () => {
    expect(
      placeInDay(
        { start: at('2026-01-15T03:00:00Z'), end: at('2026-01-15T05:00:00Z') },
        day,
        window,
        TZ,
      ),
    ).toBeNull();
    expect(
      placeInDay(
        { start: at('2026-01-16T09:00:00Z'), end: at('2026-01-16T10:00:00Z') },
        day,
        window,
        TZ,
      ),
    ).toBeNull();
    // ends exactly when the day starts
    expect(
      placeInDay({ start: at('2026-01-14T22:00:00Z'), end: day.start }, day, window, TZ),
    ).toBeNull();
  });

  it('shows a booking that spans midnight on both days', () => {
    const b = { start: at('2026-01-15T18:00:00Z'), end: at('2026-01-15T23:30:00Z') }; // 19:00 -> 00:30 next day
    const full = { fromMinute: 0, toMinute: 24 * 60 };
    const first = placeInDay(b, day, full, TZ)!;
    expect(first.topPct).toBeCloseTo((19 / 24) * 100);
    expect(first.topPct + first.heightPct).toBeCloseTo(100);
    const next = placeInDay(b, localDayBounds('2026-01-16', TZ), full, TZ)!;
    expect(next.topPct).toBe(0);
    expect(next.heightPct).toBeCloseTo((30 / (24 * 60)) * 100);
  });

  it('keeps very short bookings visible', () => {
    const p = placeInDay(
      { start: at('2026-01-15T09:00:00Z'), end: at('2026-01-15T09:05:00Z') },
      day,
      window,
      TZ,
    );
    expect(p!.heightPct).toBe(2);
  });

  it('stays on the wall clock across a DST change', () => {
    const spring = localDayBounds('2026-03-29', TZ); // clocks go forward at 02:00
    // 10:00 local that day is 08:00Z (UTC+2)
    const p = placeInDay(
      { start: at('2026-03-29T08:00:00Z'), end: at('2026-03-29T09:00:00Z') },
      spring,
      window,
      TZ,
    );
    expect(p!.topPct).toBeCloseTo((120 / 720) * 100);
  });
});

describe('visibleWindow', () => {
  it('spans the earliest opening to the latest closing, in whole hours', () => {
    expect(
      visibleWindow([
        { openFrom: '08:30', openTo: '17:15' },
        { openFrom: '09:00', openTo: '19:00' },
      ]),
    ).toEqual({
      fromMinute: 8 * 60,
      toMinute: 19 * 60,
    });
    expect(visibleWindow([{ openFrom: '07:00', openTo: '24:00' }]).toMinute).toBe(24 * 60);
  });

  it('falls back to a working day without rooms', () => {
    expect(visibleWindow([])).toEqual({ fromMinute: 480, toMinute: 1140 });
  });
});

describe('nowMarker', () => {
  it('positions now inside the window and hides it otherwise', () => {
    // 11:00 local = 10:00Z
    expect(nowMarker(at('2026-01-15T10:00:00Z'), day, window, TZ)).toBeCloseTo((180 / 720) * 100);
    expect(nowMarker(at('2026-01-15T04:00:00Z'), day, window, TZ)).toBeNull(); // 05:00 local
    expect(nowMarker(at('2026-01-16T10:00:00Z'), day, window, TZ)).toBeNull(); // another day
  });
});
