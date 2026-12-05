'use server';

import { getLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { redirect } from '@/i18n/navigation';
import { clientIp } from '@/lib/ip';
import { getConfig } from '@/server/config';
import { getDb } from '@/server/db/client';
import { login } from './login';
import { endSession } from './service';
import { clearSessionCookie, readSessionCookie, setSessionCookie } from './session-cookie';

export type LoginState = {
  error?: 'invalid_credentials' | 'rate_limited' | 'generic';
  /** Echoed back because React resets uncontrolled fields after every action. */
  email?: string;
};

let warnedUnknownIp = false;

export async function loginAction(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const locale = await getLocale();
  const ip = clientIp((await headers()).get('x-forwarded-for'), getConfig().TRUSTED_PROXY_HOPS);

  if (ip === null && !warnedUnknownIp) {
    warnedUnknownIp = true;
    // Once per process, no personal data. Per-IP login throttling is off until this is fixed.
    console.warn(
      'login: client IP unknown, check TRUSTED_PROXY_HOPS and that the proxy sets X-Forwarded-For',
    );
  }

  const email = formData.get('email');
  const echoed = typeof email === 'string' ? email : '';

  let result;
  try {
    result = await login(getDb(), {
      email,
      password: formData.get('password'),
      ip,
    });
  } catch {
    return { error: 'generic', email: echoed };
  }
  if (!result.ok) return { error: result.error, email: echoed };

  await setSessionCookie(result.token);
  // S5: fixed internal target, never a caller-supplied URL.
  redirect({ href: '/', locale });
  return {};
}

export async function logoutAction() {
  const locale = await getLocale();
  await endSession(getDb(), await readSessionCookie());
  await clearSessionCookie();
  redirect({ href: '/login', locale });
}
