import { z } from 'zod';
import { clockSchema, dateSchema, optionalText } from '@/lib/schemas';

/** A booking as entered in a form: a local date and local times in the room's time zone. */
export const bookingSchema = z.object({
  roomId: z.uuid(),
  date: dateSchema,
  startTime: clockSchema,
  endTime: clockSchema,
  title: z.string().trim().min(1).max(200),
  description: optionalText(2000),
  attendees: z.coerce.number().int().min(1).max(1000),
});
