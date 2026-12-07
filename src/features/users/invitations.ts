import { createTranslator } from 'next-intl';
import { checkPassword, generateToken, hashPassword, hashToken } from '@/features/auth';
import type { Db } from '@/server/db/client';
import type { Mailer } from '@/server/mail';
import { can, type Actor } from '@/server/policies';
import en from '../../../messages/en.json';
import fr from '../../../messages/fr.json';
import { INVITATION_TTL_HOURS, invitationExpiry, isInvitationUsable } from './domain/invitation';
import * as repo from './repository';
import { acceptInvitationSchema, inviteSchema } from './schemas';

const MESSAGES = { en, fr };

export class InvitationError extends Error {
  constructor(
    readonly code:
      'forbidden' | 'invalid_input' | 'email_taken' | 'invalid_token' | 'weak_password',
  ) {
    super(code);
  }
}

/** Creates a single-use invitation, replacing any open one for the address, and e-mails the link. */
export async function inviteUser(
  deps: { db: Db; mailer: Mailer; appUrl: string },
  actor: Actor,
  input: unknown,
  now = new Date(),
): Promise<void> {
  if (!can(actor, 'users:invite')) throw new InvitationError('forbidden');
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) throw new InvitationError('invalid_input');
  const { email, role, locale } = parsed.data;
  if (await repo.findUserByEmail(deps.db, email)) throw new InvitationError('email_taken');

  const token = generateToken();
  await deps.db.transaction(async (tx) => {
    const db = tx as unknown as Db;
    await repo.expireOpenInvitations(db, email, now);
    await repo.insertInvitation(db, {
      email,
      role,
      tokenHash: hashToken(token),
      expiresAt: invitationExpiry(now),
      invitedBy: actor.id,
    });
  });

  const t = createTranslator({
    locale,
    messages: MESSAGES[locale],
    namespace: 'Mail.invitation',
  });
  const link = `${deps.appUrl}/${locale}/invitation/${token}`;
  await deps.mailer({
    to: email,
    subject: t('subject'),
    text: t('body', { link, hours: INVITATION_TTL_HOURS }),
  });
}

/** Turns a valid invitation into an account. Returns the new user id. */
export async function acceptInvitation(
  db: Db,
  input: unknown,
  now = new Date(),
): Promise<{ id: string }> {
  const parsed = acceptInvitationSchema.safeParse(input);
  if (!parsed.success) throw new InvitationError('invalid_input');
  const { token, name, password, locale } = parsed.data;
  if (checkPassword(password).length > 0) throw new InvitationError('weak_password');
  const passwordHash = await hashPassword(password);

  try {
    return await db.transaction(async (tx) => {
      const t = tx as unknown as Db;
      const invitation = await repo.findInvitationByHash(t, hashToken(token));
      if (!invitation || !isInvitationUsable(invitation, now)) {
        throw new InvitationError('invalid_token');
      }
      // The inviter must still be allowed to invite: demotion or deactivation voids the link.
      const inviter = await repo.findActor(t, invitation.invitedBy);
      if (!inviter || !can(inviter, 'users:invite')) throw new InvitationError('invalid_token');
      if (!(await repo.markInvitationUsed(t, invitation.id, now))) {
        throw new InvitationError('invalid_token');
      }
      if (await repo.findUserByEmail(t, invitation.email.toLowerCase())) {
        throw new InvitationError('email_taken');
      }
      return repo.insertUser(t, {
        email: invitation.email.toLowerCase(),
        name,
        passwordHash,
        role: invitation.role,
        locale,
      });
    });
  } catch (e) {
    // A concurrent signup for the same address can still hit the unique index.
    if ((e as { cause?: { code?: string } }).cause?.code === '23505') {
      throw new InvitationError('email_taken');
    }
    throw e;
  }
}
