import { getLocale, getTranslations } from 'next-intl/server';
import { readSessionCookie, resolveSession } from '@/features/auth';
import { InviteForm } from '@/features/users/components/invite-form';
import { redirect } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';
import { can } from '@/server/policies';

export default async function UsersPage() {
  const [t, locale] = await Promise.all([getTranslations('Users'), getLocale()]);
  const user = await resolveSession(getDb(), await readSessionCookie());
  if (!user) redirect({ href: '/login', locale });
  // S6: authorization is checked on the server; hiding the link is cosmetic.
  if (!user || !can(user, 'users:invite')) redirect({ href: '/', locale });

  return (
    <main className="flex flex-1 flex-col gap-6 p-8">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <InviteForm />
    </main>
  );
}
