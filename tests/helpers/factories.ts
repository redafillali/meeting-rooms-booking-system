import { randomUUID } from 'node:crypto';
import * as schema from '@/server/db/schema';
import type { Db } from '@/server/db/client';

type Overrides<T> = Partial<T>;

export function userFactory(db: Db) {
  return async (o: Overrides<typeof schema.users.$inferInsert> = {}) => {
    const [row] = await db
      .insert(schema.users)
      .values({ email: `${randomUUID()}@example.test`, name: 'Test User', ...o })
      .returning();
    return row!;
  };
}

export function siteFactory(db: Db) {
  return async (o: Overrides<typeof schema.sites.$inferInsert> = {}) => {
    const [row] = await db
      .insert(schema.sites)
      .values({ name: 'Test Site', timezone: 'Africa/Casablanca', ...o })
      .returning();
    return row!;
  };
}

export function roomFactory(db: Db) {
  return async (o: Overrides<typeof schema.rooms.$inferInsert> = {}) => {
    const siteId = o.siteId ?? (await siteFactory(db)()).id;
    const [row] = await db
      .insert(schema.rooms)
      .values({ name: 'Test Room', capacity: 8, ...o, siteId })
      .returning();
    return row!;
  };
}

/** Builds the tstzrange text for a half-open [start, end) UTC period. */
export function period(startIso: string, endIso: string): string {
  return `[${startIso},${endIso})`;
}

export function bookingFactory(db: Db) {
  return async (o: Overrides<typeof schema.bookings.$inferInsert> & { period: string }) => {
    const roomId = o.roomId ?? (await roomFactory(db)()).id;
    const ownerId = o.ownerId ?? (await userFactory(db)()).id;
    const [row] = await db
      .insert(schema.bookings)
      .values({ title: 'Test booking', ...o, roomId, ownerId })
      .returning();
    return row!;
  };
}

/** One factory module for every test file. */
export function createFactories(db: Db) {
  return {
    user: userFactory(db),
    site: siteFactory(db),
    room: roomFactory(db),
    booking: bookingFactory(db),
  };
}
