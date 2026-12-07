import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb } from '../src/server/db/client';

const PAGES = ['/en/login', '/fr/login', '/en/reset', '/en', '/en/users'];

export default async function setup() {
  const { db, pool } = createDb(process.env.DATABASE_URL);
  await migrate(db, { migrationsFolder: 'src/server/db/migrations' });
  await pool.end();

  // The dev server compiles pages on first use: do it now, not inside a timed test.
  const base = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
  for (const path of PAGES) await fetch(base + path, { redirect: 'manual' });
}
