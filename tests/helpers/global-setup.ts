import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createTestDb } from './db';

// Applies migrations once per run so the test database always matches the schema.
export default async function setup() {
  const { db, pool } = createTestDb();
  await migrate(db, { migrationsFolder: 'src/server/db/migrations' });
  await pool.end();
}
