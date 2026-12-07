import { z } from 'zod';
import { LOCALES } from '@/lib/constants';
import type { Db } from '@/server/db/client';
import type { Mailer } from '@/server/mail';
import { renderMail } from '@/server/mail/templates';
import { checkPassword } from './domain/password';
import { isResetUsable, RESET_TTL_MINUTES, resetExpiry, resetLimits } from './domain/reset';
import { LOGIN_WINDOW_MINUTES } from './domain/rate-limit';
import { generateToken, hashToken } from './domain/tokens';
import { hashPassword } from './password-hash';
import * as repo from './repository';

const requestSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  locale: z.enum(LOCALES),
});

const confirmSchema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().max(1024),
});

/**
 * Sends a reset link when the address belongs to an active account with a password.
 * It always resolves the same way, so callers cannot tell whether an account exists (S3).
 */
export async function requestPasswordReset(
  deps: { db: Db; mailer: Mailer; appUrl: string },
  input: { email: unknown; locale: unknown; ip: string | null },
  now = new Date(),
): Promise<void> {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return;
  const { email, locale } = parsed.data;

  const since = new Date(now.getTime() - LOGIN_WINDOW_MINUTES * 60_000);
  if (!(await repo.reserveAttempts(deps.db, resetLimits(email, input.ip), since, now))) return;

  const user = await repo.findLoginUser(deps.db, email);
  if (!user || user.status !== 'active' || !user.passwordHash) return;

  const token = generateToken();
  await deps.db.transaction(async (tx) => {
    const db = tx as unknown as Db;
    await repo.expireOpenResets(db, user.id, now);
    await repo.insertReset(db, {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: resetExpiry(now),
    });
  });

  const link = `${deps.appUrl}/${locale}/reset/${token}`;
  await deps.mailer({
    to: email,
    ...renderMail(locale, 'passwordReset', { link, minutes: RESET_TTL_MINUTES }),
  });
}

export class ResetError extends Error {
  constructor(readonly code: 'invalid_input' | 'invalid_token' | 'weak_password') {
    super(code);
  }
}

/** Sets a new password from a valid link and signs the user out everywhere (S2, S4). */
export async function confirmPasswordReset(
  db: Db,
  input: unknown,
  now = new Date(),
): Promise<void> {
  const parsed = confirmSchema.safeParse(input);
  if (!parsed.success) throw new ResetError('invalid_input');
  if (checkPassword(parsed.data.password).length > 0) throw new ResetError('weak_password');
  const passwordHash = await hashPassword(parsed.data.password);

  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const reset = await repo.findResetByHash(t, hashToken(parsed.data.token));
    if (!reset || !isResetUsable(reset, now)) throw new ResetError('invalid_token');
    const user = await repo.findActiveUserById(t, reset.userId);
    if (!user || user.status !== 'active') throw new ResetError('invalid_token');
    if (!(await repo.markResetUsed(t, reset.id, now))) throw new ResetError('invalid_token');
    await repo.setPasswordHash(t, user.id, passwordHash);
    await repo.deleteSessionsForUser(t, user.id);
  });
}
