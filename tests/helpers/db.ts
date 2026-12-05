import { sql } from 'drizzle-orm';
import { createDb } from '@/server/db/client';

/** Same server as DATABASE_URL, but the dedicated test database. */
export function testDatabaseUrl(): string {
  const url = new URL(process.env.DATABASE_URL ?? '');
  url.pathname = '/creno_test';
  return url.toString();
}

export function createTestDb() {
  return createDb(testDatabaseUrl());
}

/** Empties every table; call in beforeEach so each test starts clean. */
export async function resetDb(db: ReturnType<typeof createTestDb>['db']) {
  // The append-only guard on audit_log must be lifted for test cleanup only.
  await db.execute(sql`ALTER TABLE audit_log DISABLE TRIGGER audit_log_no_truncate`);
  await db.execute(sql`
    DO $$
    DECLARE t text;
    BEGIN
      FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public'
      LOOP
        EXECUTE format('TRUNCATE TABLE %I RESTART IDENTITY CASCADE', t);
      END LOOP;
    END $$;
  `);
  await db.execute(sql`ALTER TABLE audit_log ENABLE TRIGGER audit_log_no_truncate`);
}
