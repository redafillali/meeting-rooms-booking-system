import { getTranslations } from 'next-intl/server';
import { logoutAction } from '@/features/auth/actions';
import { requireUser } from '@/features/auth';
import { Link } from '@/i18n/navigation';
import { can } from '@/server/policies';

export default async function Home() {
  const [t, links, user] = await Promise.all([
    getTranslations('Home'),
    getTranslations('HomeLinks'),
    requireUser(),
  ]);

  return (
    <main className="flex flex-1 flex-col items-start gap-4 p-8">
      <p className="text-xl">{t('welcome', { name: user.name })}</p>
      <nav className="flex flex-col items-start gap-2">
        <Link href="/planning" className="underline">
          {links('planning')}
        </Link>
        <Link href="/bookings" className="underline">
          {links('bookings')}
        </Link>
        <Link href="/rooms" className="underline">
          {links('rooms')}
        </Link>
        {can(user, 'equipment:manage') ? (
          <Link href="/equipment" className="underline">
            {links('equipment')}
          </Link>
        ) : null}
        {can(user, 'sites:manage') ? (
          <Link href="/sites" className="underline">
            {links('sites')}
          </Link>
        ) : null}
        {can(user, 'users:invite') ? (
          <Link href="/users" className="underline">
            {links('users')}
          </Link>
        ) : null}
      </nav>
      <form action={logoutAction}>
        <button type="submit" className="rounded border border-neutral-400 px-3 py-1.5">
          {t('signOut')}
        </button>
      </form>
    </main>
  );
}
