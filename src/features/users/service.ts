import { sql } from 'drizzle-orm';
import { checkPassword, hashPassword } from '@/features/auth';
import type { Db } from '@/server/db/client';
import { createFirstAdminSchema } from './schemas';
import * as repo from './repository';

export class SetupError extends Error {
  constructor(readonly code: 'invalid_input' | 'weak_password' | 'already_set_up') {
    super(code);
  }
}

/** Creates the first administrator; refused as soon as any admin exists. */
export async function createFirstAdmin(db: Db, input: unknown): Promise<{ id: string }> {
  const parsed = createFirstAdminSchema.safeParse(input);
  if (!parsed.success) throw new SetupError('invalid_input');
  if (checkPassword(parsed.data.password).length > 0) throw new SetupError('weak_password');
  const passwordHash = await hashPassword(parsed.data.password);

  return db.transaction(async (tx) => {
    // Serializes concurrent setups so two callers cannot both see "no admin yet".
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('creno.first_admin'))`);
    if ((await repo.countAdmins(tx as unknown as Db)) > 0) throw new SetupError('already_set_up');
    return repo.insertUser(tx as unknown as Db, {
      email: parsed.data.email,
      name: parsed.data.name,
      passwordHash,
      role: 'admin',
    });
  });
}
