'use server';

import { getLocale } from 'next-intl/server';
import { readSessionCookie, resolveSession, setSessionCookie, startSession } from '@/features/auth';
import { redirect } from '@/i18n/navigation';
import { getConfig } from '@/server/config';
import { getDb } from '@/server/db/client';
import { getMailer } from '@/server/mail';
import { revalidatePath } from 'next/cache';
import { AdminError, changeRole, setUserActive } from './administration';
import { acceptInvitation, InvitationError, inviteUser } from './invitations';

export type AcceptInvitationState = {
  error?: InvitationError['code'] | 'generic';
  name?: string;
};

export async function acceptInvitationAction(
  _previous: AcceptInvitationState,
  formData: FormData,
): Promise<AcceptInvitationState> {
  const locale = await getLocale();
  const name = formData.get('name');
  const echoed = typeof name === 'string' ? name : '';

  let userId: string;
  try {
    ({ id: userId } = await acceptInvitation(getDb(), {
      token: formData.get('token'),
      name,
      password: formData.get('password'),
      locale,
    }));
  } catch (e) {
    return { error: e instanceof InvitationError ? e.code : 'generic', name: echoed };
  }

  await setSessionCookie(await startSession(getDb(), userId));
  redirect({ href: '/', locale });
  return {};
}

/** S6: identity comes from the session, never from the form. */
async function requireActor(locale: string) {
  const actor = await resolveSession(getDb(), await readSessionCookie());
  if (!actor) redirect({ href: '/login', locale });
  // redirect() never returns, so actor is set past this point.
  return actor!;
}

export type InviteState = { error?: InvitationError['code'] | 'generic'; sent?: boolean };

export async function inviteUserAction(
  _previous: InviteState,
  formData: FormData,
): Promise<InviteState> {
  const locale = await getLocale();
  const actor = await requireActor(locale);

  try {
    await inviteUser({ db: getDb(), mailer: getMailer(), appUrl: getConfig().APP_URL }, actor, {
      email: formData.get('email'),
      role: formData.get('role'),
      locale,
    });
  } catch (e) {
    return { error: e instanceof InvitationError ? e.code : 'generic' };
  }
  return { sent: true };
}

export type AdminState = { error?: AdminError['code'] | 'generic'; done?: boolean };

async function runAdminChange(
  change: (actor: Awaited<ReturnType<typeof requireActor>>) => Promise<void>,
): Promise<AdminState> {
  const actor = await requireActor(await getLocale());
  try {
    await change(actor);
  } catch (e) {
    return { error: e instanceof AdminError ? e.code : 'generic' };
  }
  revalidatePath('/[locale]/users', 'page');
  return { done: true };
}

export async function changeRoleAction(_previous: AdminState, formData: FormData) {
  return runAdminChange((actor) =>
    changeRole(getDb(), actor, { userId: formData.get('userId'), role: formData.get('role') }),
  );
}

export async function setActiveAction(_previous: AdminState, formData: FormData) {
  return runAdminChange((actor) =>
    setUserActive(getDb(), actor, {
      userId: formData.get('userId'),
      active: formData.get('active') === 'true',
    }),
  );
}
