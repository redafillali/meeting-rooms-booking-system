import { getLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import { getDb } from '@/server/db/client';
import { resolveSession } from './service';
import { readSessionCookie } from './session-cookie';

/**
 * The signed-in user, or a redirect to the sign-in page (S6: the real session check, on the
 * server). Identity always comes from here, never from a form field.
 */
export async function requireUser() {
  const user = await resolveSession(getDb(), await readSessionCookie());
  if (!user) {
    redirect({ href: '/login', locale: await getLocale() });
    // redirect() never returns; this keeps the return type free of null.
    throw new Error('unreachable');
  }
  return user;
}
