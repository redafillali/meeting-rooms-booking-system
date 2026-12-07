import { getLocale, getTranslations } from 'next-intl/server';
import { requireUser } from '@/features/auth';
import { listEquipment, listSites } from '@/features/rooms/administration';
import { RoomForm } from '@/features/rooms/components/room-form';
import { Link, redirect } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';
import { can } from '@/server/policies';

export default async function NewRoomPage() {
  const [t, locale, user] = await Promise.all([
    getTranslations('Rooms'),
    getLocale(),
    requireUser(),
  ]);
  if (!can(user, 'rooms:manage')) {
    redirect({ href: '/rooms', locale });
    return null;
  }
  const [sites, equipment] = await Promise.all([
    listSites(getDb(), user),
    listEquipment(getDb(), user),
  ]);

  return (
    <main className="flex flex-1 flex-col gap-4 p-8">
      <Link href="/rooms" className="underline">
        {t('back')}
      </Link>
      <h1 className="text-2xl font-semibold">{t('new')}</h1>
      {sites.length === 0 ? (
        <p>{t('form.noSite')}</p>
      ) : (
        <RoomForm sites={sites} equipment={equipment} />
      )}
    </main>
  );
}
