import { z } from 'zod';

/** Field schemas shared by several features (DRY rule 1). */
export const idSchema = z.object({ id: z.uuid() });

/** "08:30", or "24:00" for midnight closing. */
export const clockSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/);

/** A real calendar date, "YYYY-MM-DD". */
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, 'not a real date');

/** Optional free text: trimmed, capped, and stored as null when empty. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));
