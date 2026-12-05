import { z } from 'zod';
import type { Db } from '@/server/db/client';
import { LOGIN_WINDOW_MINUTES, loginLimits, pairKey } from './domain/rate-limit';
import { hashPassword, verifyPassword } from './password-hash';
import * as repo from './repository';
import { startSession } from './service';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(1024),
});

type LoginResult =
  { ok: true; token: string } | { ok: false; error: 'invalid_credentials' | 'rate_limited' };

// Verified against when the e-mail is unknown, so timing does not reveal which accounts exist (S3).
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword('not-a-real-password-for-timing'));

/** One generic error for every failure except throttling, which is not account-specific. */
export async function login(
  db: Db,
  input: { email: unknown; password: unknown; ip: string | null },
  now = new Date(),
): Promise<LoginResult> {
  const parsed = loginSchema.safeParse(input);
  const email = parsed.success ? parsed.data.email : 'invalid';
  const since = new Date(now.getTime() - LOGIN_WINDOW_MINUTES * 60_000);

  // Reserved before verifying, so every attempt counts even when many arrive at once (S3).
  const reserved = await repo.reserveAttempts(db, loginLimits(email, input.ip), since, now);
  if (!reserved) return { ok: false, error: 'rate_limited' };

  const user = parsed.success ? await repo.findLoginUser(db, parsed.data.email) : undefined;
  const hash = user?.passwordHash ?? (await getDummyHash());
  const valid = parsed.success && (await verifyPassword(hash, parsed.data.password));

  if (!user || !valid || user.status !== 'active') {
    return { ok: false, error: 'invalid_credentials' }; // the reserved rows stay as the failure
  }
  await repo.releaseAttempts(db, reserved, input.ip ? pairKey(email, input.ip) : null);
  return { ok: true, token: await startSession(db, user.id, now) };
}
