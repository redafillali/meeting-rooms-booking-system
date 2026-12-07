'use server';

import { getLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { after } from 'next/server';
import { redirect } from '@/i18n/navigation';
import { clientIp } from '@/lib/ip';
import { getConfig } from '@/server/config';
import { getDb } from '@/server/db/client';
import { getMailer } from '@/server/mail';
import { login } from './login';
import { confirmPasswordReset, requestPasswordReset, ResetError } from './reset';
import { endSession } from './service';
import { clearSessionCookie, readSessionCookie, setSessionCookie } from './session-cookie';

export type LoginState = {
  error?: 'invalid_credentials' | 'rate_limited' | 'generic';
  /** Echoed back because React resets uncontrolled fields after every action. */
  email?: string;
};

let warnedUnknownIp = false;

/** Client IP for throttling; warns once per process when it cannot be determined. */
async function requestIp(): Promise<string | null> {
  const ip = clientIp((await headers()).get('x-forwarded-for'), getConfig().TRUSTED_PROXY_HOPS);
  if (ip === null && !warnedUnknownIp) {
    warnedUnknownIp = true;
    // Once per process, no personal data. Per-IP throttling is off until this is fixed.
    console.warn(
      'auth: client IP unknown, check TRUSTED_PROXY_HOPS and that the proxy sets X-Forwarded-For',
    );
  }
  return ip;
}

export async function loginAction(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const locale = await getLocale();
  const ip = await requestIp();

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

export type RequestResetState = { sent?: boolean };

/** Same visible outcome whether or not the account exists; the work runs after the response (S3). */
export async function requestResetAction(
  _previous: RequestResetState,
  formData: FormData,
): Promise<RequestResetState> {
  const locale = await getLocale();
  const ip = await requestIp();
  const email = formData.get('email');
  const config = getConfig();

  after(async () => {
    try {
      await requestPasswordReset(
        { db: getDb(), mailer: getMailer(), appUrl: config.APP_URL },
        { email, locale, ip },
      );
    } catch {
      // Not shown to the caller; a failure must not reveal which addresses exist.
    }
  });
  return { sent: true };
}

export type ConfirmResetState = { error?: ResetError['code'] | 'generic' };

export async function confirmResetAction(
  _previous: ConfirmResetState,
  formData: FormData,
): Promise<ConfirmResetState> {
  const locale = await getLocale();
  try {
    await confirmPasswordReset(getDb(), {
      token: formData.get('token'),
      password: formData.get('password'),
    });
  } catch (e) {
    return { error: e instanceof ResetError ? e.code : 'generic' };
  }
  redirect({ href: '/login', locale });
  return {};
}
