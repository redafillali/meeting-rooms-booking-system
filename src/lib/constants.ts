// Single source of truth for enums: PostgreSQL enums derive from these.
export const ROLES = ['admin', 'manager', 'user'] as const;
export const USER_STATUSES = ['active', 'deactivated'] as const;
export const BOOKING_STATUSES = ['confirmed', 'cancelled'] as const;
export const OUTBOX_STATUSES = ['pending', 'sent', 'failed'] as const;
export const LOCALES = ['en', 'fr'] as const;
