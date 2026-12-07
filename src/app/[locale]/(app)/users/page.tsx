import { getLocale, getTranslations } from 'next-intl/server';
import { readSessionCookie, resolveSession } from '@/features/auth';
import { listUsers } from '@/features/users/administration';
import { InviteForm } from '@/features/users/components/invite-form';
import { UserRow } from '@/features/users/components/user-row';
import { redirect } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';
import { can } from '@/server/policies';

export default async function UsersPage() {
  const [t, locale] = await Promise.all([getTranslations('Users'), getLocale()]);
  const user = await resolveSession(getDb(), await readSessionCookie());
  // S6: authorization is checked on the server; hiding the link is cosmetic.
  if (!user || !can(user, 'users:list')) {
    redirect({ href: user ? '/' : '/login', locale });
    return null;
  }

  const rows = await listUsers(getDb(), user);

  return (
    <main className="flex flex-1 flex-col gap-8 p-8">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <InviteForm />
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">{t('list.title')}</h2>
        <table className="w-full max-w-4xl text-left text-sm">
          <thead>
            <tr>
              <th className="pr-4 pb-2">{t('list.email')}</th>
              <th className="pr-4 pb-2">{t('list.name')}</th>
              <th className="pr-4 pb-2">{t('list.role')}</th>
              <th className="pr-4 pb-2">{t('list.status')}</th>
              <th className="pb-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <UserRow key={r.id} user={r} isSelf={r.id === user.id} />
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
