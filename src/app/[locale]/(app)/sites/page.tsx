import { getLocale, getTranslations } from 'next-intl/server';
import { requireUser } from '@/features/auth';
import { listSites } from '@/features/rooms/administration';
import { SiteRow } from '@/features/rooms/components/site-row';
import { redirect } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';
import { can } from '@/server/policies';

export default async function SitesPage() {
  const [t, locale, user] = await Promise.all([
    getTranslations('Sites'),
    getLocale(),
    requireUser(),
  ]);
  if (!can(user, 'sites:manage')) {
    redirect({ href: '/', locale });
    return null;
  }
  const sites = await listSites(getDb(), user);
  const zones = ['UTC', ...Intl.supportedValuesOf('timeZone')];

  return (
    <main className="flex flex-1 flex-col gap-4 p-8">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <datalist id="time-zones">
        {zones.map((z) => (
          <option key={z} value={z} />
        ))}
      </datalist>
      <ul className="max-w-4xl">
        <SiteRow />
        {sites.map((s) => (
          <SiteRow key={s.id} site={s} />
        ))}
      </ul>
      {sites.length === 0 ? <p>{t('empty')}</p> : null}
    </main>
  );
}
