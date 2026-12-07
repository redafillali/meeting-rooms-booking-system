import { describe, expect, it } from 'vitest';
import { checkBooking, type RoomRules } from '@/features/bookings/domain/rules';
import { roomRulesSchema, roomSchema, siteSchema } from '@/features/rooms/schemas';

const uuid = '00000000-0000-4000-8000-000000000001';
const room = {
  siteId: uuid,
  name: 'Atlas',
  capacity: '8',
  openFrom: '08:00',
  openTo: '19:00',
  active: true,
  equipmentIds: [],
  rules: {},
};

describe('roomRulesSchema', () => {
  it('fills defaults, so rows saved before rules existed still parse', () => {
    expect(roomRulesSchema.parse({})).toEqual({
      minDurationMinutes: 15,
      maxDurationMinutes: 240,
      minNoticeMinutes: 0,
      maxAdvanceDays: 90,
    });
  });

  it('coerces form strings and rejects out-of-range or inconsistent values', () => {
    expect(
      roomRulesSchema.parse({ maxDurationMinutes: '60', minDurationMinutes: '30' }),
    ).toMatchObject({
      minDurationMinutes: 30,
      maxDurationMinutes: 60,
    });
    expect(roomRulesSchema.safeParse({ minDurationMinutes: 4 }).success).toBe(false);
    expect(roomRulesSchema.safeParse({ maxAdvanceDays: 0 }).success).toBe(false);
    expect(
      roomRulesSchema.safeParse({ minDurationMinutes: 120, maxDurationMinutes: 60 }).success,
    ).toBe(false);
    expect(roomRulesSchema.safeParse({ minNoticeMinutes: 1.5 }).success).toBe(false);
  });

  it('produces exactly what the booking rules consume', () => {
    const rules: RoomRules = roomRulesSchema.parse({ maxDurationMinutes: 60 });
    const violations = checkBooking({
      period: { start: new Date('2026-01-13T08:00:00Z'), end: new Date('2026-01-13T10:00:00Z') },
      attendees: 1,
      room: { timeZone: 'UTC', openFrom: '08:00', openTo: '19:00', capacity: 8, rules },
      now: new Date('2026-01-12T08:00:00Z'),
    });
    expect(violations).toEqual(['too_long']);
  });
});

describe('roomSchema', () => {
  it('accepts a valid room and normalizes optional text', () => {
    const r = roomSchema.parse({ ...room, floor: ' ', description: '' });
    expect(r).toMatchObject({ capacity: 8, floor: null, description: null });
  });

  it.each([
    ['empty name', { name: '  ' }],
    ['zero capacity', { capacity: '0' }],
    ['bad clock', { openFrom: '8:00' }],
    ['closing before opening', { openFrom: '18:00', openTo: '09:00' }],
    ['same opening and closing', { openFrom: '09:00', openTo: '09:00' }],
    ['bad site id', { siteId: 'nope' }],
    ['bad equipment id', { equipmentIds: ['nope'] }],
  ])('rejects %s', (_n, patch) =>
    expect(roomSchema.safeParse({ ...room, ...patch }).success).toBe(false),
  );

  it('allows closing at midnight', () => {
    expect(roomSchema.safeParse({ ...room, openTo: '24:00' }).success).toBe(true);
  });
});

describe('siteSchema', () => {
  it('checks the IANA time zone', () => {
    expect(siteSchema.safeParse({ name: 'HQ', timezone: 'Africa/Casablanca' }).success).toBe(true);
    expect(siteSchema.safeParse({ name: 'HQ', timezone: 'Mars/Olympus' }).success).toBe(false);
    expect(siteSchema.safeParse({ name: 'HQ', timezone: 'UTC' }).success).toBe(true);
  });
});
