import { getLocale, getTranslations } from 'next-intl/server';
import { requireUser } from '@/features/auth';
import { listEquipment } from '@/features/rooms/administration';
import { EquipmentRow } from '@/features/rooms/components/equipment-row';
import { redirect } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';
import { can } from '@/server/policies';

export default async function EquipmentPage() {
  const [t, locale, user] = await Promise.all([
    getTranslations('Equipment'),
    getLocale(),
    requireUser(),
  ]);
  if (!can(user, 'equipment:manage')) {
    redirect({ href: '/', locale });
    return null;
  }
  const items = await listEquipment(getDb(), user);

  return (
    <main className="flex flex-1 flex-col gap-4 p-8">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <ul className="max-w-4xl">
        <EquipmentRow />
        {items.map((e) => (
          <EquipmentRow key={e.id} item={e} />
        ))}
      </ul>
      {items.length === 0 ? <p>{t('empty')}</p> : null}
    </main>
  );
}
