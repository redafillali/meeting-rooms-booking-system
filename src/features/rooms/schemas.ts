import { z } from 'zod';

const name = z.string().trim().min(1).max(100);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

/** "08:30" or "24:00" (closing at midnight). */
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/);

const timeZone = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, 'unknown IANA time zone');

export const siteSchema = z.object({ name, timezone: timeZone, address: optionalText(300) });

export const equipmentSchema = z.object({ name });

/**
 * The one definition of per-room booking rules: validates the form, the jsonb column and the
 * values handed to the booking domain. Missing fields take the defaults, so old rows still parse.
 */
export const roomRulesSchema = z
  .object({
    minDurationMinutes: z.coerce.number().int().min(5).max(1440).default(15),
    maxDurationMinutes: z.coerce.number().int().min(5).max(1440).default(240),
    minNoticeMinutes: z.coerce.number().int().min(0).max(43_200).default(0),
    maxAdvanceDays: z.coerce.number().int().min(1).max(730).default(90),
  })
  .refine((r) => r.minDurationMinutes <= r.maxDurationMinutes, {
    path: ['maxDurationMinutes'],
    message: 'maximum duration must not be below the minimum',
  });

export const roomSchema = z
  .object({
    siteId: z.uuid(),
    name,
    capacity: z.coerce.number().int().min(1).max(1000),
    floor: optionalText(50),
    description: optionalText(1000),
    openFrom: clock,
    openTo: clock,
    active: z.boolean(),
    equipmentIds: z.array(z.uuid()).max(100),
    rules: roomRulesSchema,
  })
  .refine((r) => r.openFrom < r.openTo, {
    path: ['openTo'],
    message: 'closing time must be after opening time',
  });

export const idSchema = z.object({ id: z.uuid() });
