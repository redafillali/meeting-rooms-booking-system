import { getTranslations } from 'next-intl/server';
import { requireUser } from '@/features/auth';
import { BookingForm } from '@/features/bookings/components/booking-form';
import { listRooms } from '@/features/rooms';
import { Link } from '@/i18n/navigation';
import { dateSchema } from '@/lib/schemas';
import { getDb } from '@/server/db/client';

type Search = Promise<{ room?: string; date?: string; start?: string }>;

export default async function NewBookingPage({ searchParams }: { searchParams: Search }) {
  const [t, user, params] = await Promise.all([
    getTranslations('Bookings'),
    requireUser(),
    searchParams,
  ]);
  const rooms = (await listRooms(getDb(), user))
    .filter((r) => r.active)
    .map((r) => ({ id: r.id, label: `${r.siteName} / ${r.name}` }));
  const date = dateSchema.safeParse(params.date).data ?? new Date().toISOString().slice(0, 10);
  const start = /^\d{2}:\d{2}$/.test(params.start ?? '') ? params.start! : '09:00';

  return (
    <main className="flex flex-1 flex-col gap-4 p-8">
      <Link href="/bookings" className="underline">
        {t('back')}
      </Link>
      <h1 className="text-2xl font-semibold">{t('newTitle')}</h1>
      {rooms.length === 0 ? (
        <p>{t('form.noRoom')}</p>
      ) : (
        <BookingForm
          rooms={rooms}
          values={{
            roomId: rooms.find((r) => r.id === params.room)?.id ?? rooms[0]!.id,
            date,
            startTime: start,
            endTime: '10:00',
            title: '',
            description: null,
            attendees: 1,
          }}
        />
      )}
    </main>
  );
}
