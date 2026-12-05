import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { verifyPassword } from '@/features/auth';
import { createFirstAdmin, SetupError } from '@/features/users';
import { createTestDb, resetDb } from '../helpers/db';
import { createFactories } from '../helpers/factories';

const { db, pool } = createTestDb();
const make = createFactories(db);
const input = { email: ' Admin@Example.test ', name: 'Ada', password: 'a long passphrase here' };

beforeEach(() => resetDb(db));
afterAll(() => pool.end());

const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof SetupError ? e.code : 'other';
  }
  return 'none';
};

describe('createFirstAdmin', () => {
  it('creates an admin with a normalized e-mail and an argon2id hash', async () => {
    await createFirstAdmin(db, input);
    const { rows } = await pool.query('select email, role, password_hash from users');
    expect(rows[0]).toMatchObject({ email: 'admin@example.test', role: 'admin' });
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(rows[0].password_hash, input.password)).toBe(true);
    expect(await verifyPassword(rows[0].password_hash, 'wrong password!!')).toBe(false);
  });

  it('is refused once an admin exists', async () => {
    await make.user({ role: 'admin' });
    expect(await code(createFirstAdmin(db, input))).toBe('already_set_up');
  });

  it('still works when only non-admin users exist', async () => {
    await make.user({ role: 'user' });
    expect(await code(createFirstAdmin(db, input))).toBe('none');
  });

  it('rejects weak passwords and bad input', async () => {
    expect(await code(createFirstAdmin(db, { ...input, password: 'short' }))).toBe('weak_password');
    expect(await code(createFirstAdmin(db, { ...input, email: 'nope' }))).toBe('invalid_input');
    expect(await code(createFirstAdmin(db, {}))).toBe('invalid_input');
  });

  it('lets exactly one of several concurrent setups win', async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        code(createFirstAdmin(db, { ...input, email: `a${i}@example.test` })),
      ),
    );
    expect(results.filter((r) => r === 'none')).toHaveLength(1);
    expect(results.filter((r) => r === 'already_set_up')).toHaveLength(4);
  });
});
