import { getTranslations } from 'next-intl/server';
import { requireUser } from '@/features/auth';
import { listRooms } from '@/features/rooms/administration';
import { Link } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';
import { can } from '@/server/policies';

export default async function RoomsPage() {
  const [t, user] = await Promise.all([getTranslations('Rooms'), requireUser()]);
  const rooms = await listRooms(getDb(), user);
  const manage = can(user, 'rooms:manage');

  return (
    <main className="flex flex-1 flex-col gap-4 p-8">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      {manage ? (
        <Link href="/rooms/new" className="underline">
          {t('new')}
        </Link>
      ) : null}
      {rooms.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <table className="w-full max-w-4xl text-left text-sm">
          <thead>
            <tr>
              <th className="pr-4 pb-2">{t('list.name')}</th>
              <th className="pr-4 pb-2">{t('list.site')}</th>
              <th className="pr-4 pb-2">{t('list.capacity')}</th>
              <th className="pr-4 pb-2">{t('list.floor')}</th>
              <th className="pr-4 pb-2">{t('list.equipment')}</th>
              <th className="pb-2">{t('list.status')}</th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => (
              <tr key={r.id} className="border-t border-neutral-300">
                <td className="py-2 pr-4">
                  {manage ? (
                    <Link href={`/rooms/${r.id}`} className="underline">
                      {r.name}
                    </Link>
                  ) : (
                    r.name
                  )}
                </td>
                <td className="py-2 pr-4">{r.siteName}</td>
                <td className="py-2 pr-4">{r.capacity}</td>
                <td className="py-2 pr-4">{r.floor}</td>
                <td className="py-2 pr-4">{r.equipment.join(', ')}</td>
                <td className="py-2">{r.active ? t('list.active') : t('list.inactive')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
