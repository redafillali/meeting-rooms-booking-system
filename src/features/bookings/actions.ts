'use server';

import { revalidatePath } from 'next/cache';
import { getLocale } from 'next-intl/server';
import { requireUser } from '@/features/auth';
import { redirect } from '@/i18n/navigation';
import { formText } from '@/lib/forms';
import { getDb } from '@/server/db/client';
import type { BookingViolation } from './domain/rules';
import { BookingError, cancelBooking, createBooking, updateBooking } from './service';

export type BookingState = {
  error?: BookingError['code'] | 'generic';
  violations?: BookingViolation[];
  done?: boolean;
};

const bookingFields = (f: FormData) => ({
  id: formText(f, 'id'),
  roomId: formText(f, 'roomId'),
  date: formText(f, 'date'),
  startTime: formText(f, 'startTime'),
  endTime: formText(f, 'endTime'),
  title: formText(f, 'title'),
  description: formText(f, 'description'),
  attendees: formText(f, 'attendees'),
});

async function run(
  change: (actor: Awaited<ReturnType<typeof requireUser>>) => Promise<void>,
): Promise<BookingState> {
  const actor = await requireUser();
  try {
    await change(actor);
  } catch (e) {
    if (e instanceof BookingError) return { error: e.code, violations: e.violations };
    return { error: 'generic' };
  }
  revalidatePath('/', 'layout');
  return { done: true };
}

/** Creates a booking, or updates it when the form carries an id. */
export async function saveBookingAction(_p: BookingState, f: FormData): Promise<BookingState> {
  const locale = await getLocale();
  const state = await run(async (actor) => {
    if (formText(f, 'id')) await updateBooking(getDb(), actor, bookingFields(f));
    else await createBooking(getDb(), actor, bookingFields(f));
  });
  // S5: fixed internal target.
  if (state.done) redirect({ href: '/bookings', locale });
  return state;
}

export async function cancelBookingAction(_p: BookingState, f: FormData): Promise<BookingState> {
  return run((actor) => cancelBooking(getDb(), actor, { id: formText(f, 'id') }));
}
