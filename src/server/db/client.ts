import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getConfig } from '@/server/config';
import * as schema from './schema';

export function createDb(connectionString = getConfig().DATABASE_URL) {
  const pool = new Pool({ connectionString });
  return { db: drizzle(pool, { schema }), pool };
}

export type Db = ReturnType<typeof createDb>['db'];

let shared: Db | undefined;

/** One pool per server process, for requests. Scripts and tests build their own with createDb. */
export function getDb(): Db {
  shared ??= createDb().db;
  return shared;
}
