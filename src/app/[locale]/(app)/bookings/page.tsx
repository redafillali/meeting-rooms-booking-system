import { getFormatter, getTranslations } from 'next-intl/server';
import { requireUser } from '@/features/auth';
import { CancelButton } from '@/features/bookings/components/cancel-button';
import { listMyBookings } from '@/features/bookings/service';
import { Link } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';

type Row = Awaited<ReturnType<typeof listMyBookings>>['upcoming'][number];

export default async function MyBookingsPage() {
  const [t, format, user] = await Promise.all([
    getTranslations('Bookings'),
    getFormatter(),
    requireUser(),
  ]);
  const { upcoming, past } = await listMyBookings(getDb(), user);
  const when = (b: Row) =>
    `${format.dateTime(b.start, { dateStyle: 'medium', timeStyle: 'short' })} - ${format.dateTime(b.end, { timeStyle: 'short' })}`;

  return (
    <main className="flex flex-1 flex-col gap-6 p-8">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <Link href="/bookings/new" className="underline">
        {t('newTitle')}
      </Link>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t('upcoming')}</h2>
        {upcoming.length === 0 ? (
          <p>{t('noUpcoming')}</p>
        ) : (
          <table className="w-full max-w-4xl text-left text-sm">
            <thead>
              <tr>
                <th className="pr-4 pb-2">{t('when')}</th>
                <th className="pr-4 pb-2">{t('room')}</th>
                <th className="pr-4 pb-2">{t('titleCol')}</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {upcoming.map((b) => (
                <tr key={b.id} className="border-t border-neutral-300 align-top">
                  <td className="py-2 pr-4">{when(b)}</td>
                  <td className="py-2 pr-4">{b.roomName}</td>
                  <td className="py-2 pr-4">{b.title}</td>
                  <td className="flex flex-col gap-1 py-2">
                    <Link href={`/bookings/${b.id}`} className="underline">
                      {t('edit')}
                    </Link>
                    <CancelButton id={b.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t('past')}</h2>
        {past.length === 0 ? (
          <p>{t('noPast')}</p>
        ) : (
          <table className="w-full max-w-4xl text-left text-sm">
            <thead>
              <tr>
                <th className="pr-4 pb-2">{t('when')}</th>
                <th className="pr-4 pb-2">{t('room')}</th>
                <th className="pb-2">{t('titleCol')}</th>
              </tr>
            </thead>
            <tbody>
              {past.map((b) => (
                <tr key={b.id} className="border-t border-neutral-300">
                  <td className="py-2 pr-4">{when(b)}</td>
                  <td className="py-2 pr-4">{b.roomName}</td>
                  <td className="py-2">{b.title}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
