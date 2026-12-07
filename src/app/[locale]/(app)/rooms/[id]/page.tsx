import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { requireUser } from '@/features/auth';
import { getRoom, listEquipment, listSites, RoomsError } from '@/features/rooms/administration';
import { RoomForm } from '@/features/rooms/components/room-form';
import { Link, redirect } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';
import { can } from '@/server/policies';

export default async function EditRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const [t, locale, user, { id }] = await Promise.all([
    getTranslations('Rooms'),
    getLocale(),
    requireUser(),
    params,
  ]);
  if (!can(user, 'rooms:manage')) {
    redirect({ href: '/rooms', locale });
    return null;
  }
  const room = await getRoom(getDb(), user, { id }).catch((e) => {
    if (e instanceof RoomsError && (e.code === 'not_found' || e.code === 'invalid_input')) {
      return null;
    }
    throw e;
  });
  if (!room) notFound();
  const [sites, equipment] = await Promise.all([
    listSites(getDb(), user),
    listEquipment(getDb(), user),
  ]);

  return (
    <main className="flex flex-1 flex-col gap-4 p-8">
      <Link href="/rooms" className="underline">
        {t('back')}
      </Link>
      <h1 className="text-2xl font-semibold">{t('edit')}</h1>
      <RoomForm sites={sites} equipment={equipment} room={room} />
    </main>
  );
}
