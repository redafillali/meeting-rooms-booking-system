import { createFirstAdmin, SetupError } from '@/features/users';
import { createDb } from '@/server/db/client';

// The password comes from the environment, never argv, so it stays out of shell history and ps.
const { ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD } = process.env;
const { db, pool } = createDb();
try {
  await createFirstAdmin(db, { email: ADMIN_EMAIL, name: ADMIN_NAME, password: ADMIN_PASSWORD });
  console.log('administrator created');
} catch (e) {
  console.error(e instanceof SetupError ? `setup refused: ${e.code}` : 'setup failed');
  process.exitCode = 1;
} finally {
  await pool.end();
}
