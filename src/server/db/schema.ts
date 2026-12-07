import { sql } from 'drizzle-orm';
import {
  check,
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
  boolean,
} from 'drizzle-orm/pg-core';
import { BOOKING_STATUSES, LOCALES, OUTBOX_STATUSES, ROLES, USER_STATUSES } from '@/lib/constants';

export const roleEnum = pgEnum('role', ROLES);
export const userStatusEnum = pgEnum('user_status', USER_STATUSES);
export const bookingStatusEnum = pgEnum('booking_status', BOOKING_STATUSES);
export const outboxStatusEnum = pgEnum('outbox_status', OUTBOX_STATUSES);
export const localeEnum = pgEnum('locale', LOCALES);

/** PostgreSQL tstzrange, written and read as its text form, e.g. ["2026-01-01 09:00+00","...)". */
export const tstzrange = customType<{ data: string }>({
  dataType: () => 'tstzrange',
});

const id = () => uuid('id').primaryKey().defaultRandom();
const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const users = pgTable(
  'users',
  {
    id: id(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    passwordHash: text('password_hash'),
    role: roleEnum('role').notNull().default('user'),
    locale: localeEnum('locale').notNull().default('en'),
    status: userStatusEnum('status').notNull().default('active'),
    ...timestamps,
  },
  (t) => [uniqueIndex('users_email_lower_idx').on(sql`lower(${t.email})`)],
);

export const invitations = pgTable('invitations', {
  id: id(),
  email: text('email').notNull(),
  role: roleEnum('role').notNull().default('user'),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  invitedBy: uuid('invited_by')
    .notNull()
    .references(() => users.id),
  ...timestamps,
});

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const sites = pgTable(
  'sites',
  {
    id: id(),
    name: text('name').notNull(),
    timezone: text('timezone').notNull(),
    address: text('address'),
    ...timestamps,
  },
  (t) => [uniqueIndex('sites_name_lower_idx').on(sql`lower(${t.name})`)],
);

export const rooms = pgTable(
  'rooms',
  {
    id: id(),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id),
    name: text('name').notNull(),
    capacity: integer('capacity').notNull(),
    floor: text('floor'),
    description: text('description'),
    openFrom: time('open_from').notNull().default('08:00'),
    openTo: time('open_to').notNull().default('19:00'),
    active: boolean('active').notNull().default(true),
    rules: jsonb('rules').$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (t) => [
    index('rooms_site_idx').on(t.siteId),
    uniqueIndex('rooms_site_name_lower_idx').on(t.siteId, sql`lower(${t.name})`),
    check('rooms_capacity_positive', sql`${t.capacity} > 0`),
    check('rooms_hours_valid', sql`${t.openFrom} < ${t.openTo}`),
  ],
);

export const equipment = pgTable(
  'equipment',
  {
    id: id(),
    name: text('name').notNull().unique(),
    ...timestamps,
  },
  (t) => [uniqueIndex('equipment_name_lower_idx').on(sql`lower(${t.name})`)],
);

export const roomEquipment = pgTable(
  'room_equipment',
  {
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    equipmentId: uuid('equipment_id')
      .notNull()
      .references(() => equipment.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.roomId, t.equipmentId] })],
);

export const bookingSeries = pgTable('booking_series', {
  id: id(),
  roomId: uuid('room_id')
    .notNull()
    .references(() => rooms.id),
  ownerId: uuid('owner_id')
    .notNull()
    .references(() => users.id),
  rrule: text('rrule').notNull(),
  startsOn: timestamp('starts_on', { withTimezone: true }).notNull(),
  endsOn: timestamp('ends_on', { withTimezone: true }),
  ...timestamps,
});

// The exclusion constraint "bookings_no_overlap" lives in a raw SQL migration.
export const bookings = pgTable(
  'bookings',
  {
    id: id(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id),
    seriesId: uuid('series_id').references(() => bookingSeries.id),
    title: text('title').notNull(),
    description: text('description'),
    attendeesCount: integer('attendees_count').notNull().default(1),
    period: tstzrange('period').notNull(),
    status: bookingStatusEnum('status').notNull().default('confirmed'),
    ...timestamps,
  },
  (t) => [index('bookings_room_idx').on(t.roomId), index('bookings_owner_idx').on(t.ownerId)],
);

export const auditLog = pgTable('audit_log', {
  id: id(),
  actorId: uuid('actor_id').references(() => users.id),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id').notNull(),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  ...timestamps,
});

export const notificationOutbox = pgTable(
  'notification_outbox',
  {
    id: id(),
    type: text('type').notNull(),
    recipientId: uuid('recipient_id')
      .notNull()
      .references(() => users.id),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    status: outboxStatusEnum('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    runAt: timestamp('run_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [index('outbox_due_idx').on(t.status, t.runAt)],
);

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  ...timestamps,
});

/** Failed login attempts, keyed by "email:<address>" or "ip:<address>" (S3). */
export const loginAttempts = pgTable(
  'login_attempts',
  {
    id: id(),
    key: text('key').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('login_attempts_key_at_idx').on(t.key, t.at)],
);

export const passwordResets = pgTable(
  'password_resets',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('password_resets_user_idx').on(t.userId)],
);
