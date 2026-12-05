import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb } from '@/server/db/client';

// S16: MIGRATION_DATABASE_URL lets migrations run with a more privileged role than the app.
const url = process.env.MIGRATION_DATABASE_URL;
const { db, pool } = url ? createDb(url) : createDb();
await migrate(db, { migrationsFolder: 'src/server/db/migrations' });
await pool.end();
console.log('migrations applied');
