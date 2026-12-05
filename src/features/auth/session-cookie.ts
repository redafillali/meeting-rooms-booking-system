import { cookies } from 'next/headers';
import { getConfig } from '@/server/config';
import { SESSION_ABSOLUTE_HOURS, SESSION_COOKIE } from './domain/sessions';

// S2: HttpOnly, Secure in production, SameSite=Lax.
export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: getConfig().NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_ABSOLUTE_HOURS * 3600,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function readSessionCookie(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}
