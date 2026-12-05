import { getLocale, getTranslations } from 'next-intl/server';
import { logoutAction } from '@/features/auth/actions';
import { readSessionCookie } from '@/features/auth/session-cookie';
import { resolveSession } from '@/features/auth';
import { redirect } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';

export default async function Home() {
  const [t, locale] = await Promise.all([getTranslations('Home'), getLocale()]);
  // S6: the real session check, server-side. The proxy redirect is only a shortcut.
  const user = await resolveSession(getDb(), await readSessionCookie());
  if (!user) redirect({ href: '/login', locale });

  return (
    <main className="flex flex-1 flex-col items-start gap-4 p-8">
      <p className="text-xl">{t('welcome', { name: user?.name ?? '' })}</p>
      <form action={logoutAction}>
        <button type="submit" className="rounded border border-neutral-400 px-3 py-1.5">
          {t('signOut')}
        </button>
      </form>
    </main>
  );
}
