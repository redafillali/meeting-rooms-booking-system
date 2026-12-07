import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { requireUser } from '@/features/auth';
import { BookingForm } from '@/features/bookings/components/booking-form';
import { BookingError, getBookingForEdit } from '@/features/bookings/service';
import { listRooms } from '@/features/rooms';
import { Link, redirect } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';

export default async function EditBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const [t, locale, user, { id }] = await Promise.all([
    getTranslations('Bookings'),
    getLocale(),
    requireUser(),
    params,
  ]);
  const booking = await getBookingForEdit(getDb(), user, { id }).catch((e) => {
    if (e instanceof BookingError && (e.code === 'not_found' || e.code === 'invalid_input')) {
      return null;
    }
    if (e instanceof BookingError && e.code === 'forbidden') return 'forbidden' as const;
    throw e;
  });
  if (booking === 'forbidden') {
    redirect({ href: '/bookings', locale });
    return null;
  }
  if (!booking) notFound();

  const rooms = (await listRooms(getDb(), user))
    .filter((r) => r.active || r.id === booking.roomId)
    .map((r) => ({ id: r.id, label: `${r.siteName} / ${r.name}` }));

  return (
    <main className="flex flex-1 flex-col gap-4 p-8">
      <Link href="/bookings" className="underline">
        {t('back')}
      </Link>
      <h1 className="text-2xl font-semibold">{t('editTitle')}</h1>
      <p>{t('form.owner', { name: booking.ownerName })}</p>
      {booking.editable ? (
        <BookingForm rooms={rooms} values={{ ...booking, attendees: booking.attendees }} />
      ) : (
        <p>{t('form.finished')}</p>
      )}
    </main>
  );
}
