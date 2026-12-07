import { getLocale, getTranslations } from 'next-intl/server';
import { logoutAction } from '@/features/auth/actions';
import { readSessionCookie, resolveSession } from '@/features/auth';
import { Link, redirect } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';
import { can } from '@/server/policies';

export default async function Home() {
  const [t, links, locale] = await Promise.all([
    getTranslations('Home'),
    getTranslations('HomeLinks'),
    getLocale(),
  ]);
  // S6: the real session check, server-side. The proxy redirect is only a shortcut.
  const user = await resolveSession(getDb(), await readSessionCookie());
  if (!user) redirect({ href: '/login', locale });

  return (
    <main className="flex flex-1 flex-col items-start gap-4 p-8">
      <p className="text-xl">{t('welcome', { name: user?.name ?? '' })}</p>
      {user && can(user, 'users:invite') ? (
        <Link href="/users" className="underline">
          {links('users')}
        </Link>
      ) : null}
      <form action={logoutAction}>
        <button type="submit" className="rounded border border-neutral-400 px-3 py-1.5">
          {t('signOut')}
        </button>
      </form>
    </main>
  );
}
