import { eq } from 'drizzle-orm';
import type { Db } from '@/server/db/client';
import { users } from '@/server/db/schema';

export async function countAdmins(db: Db): Promise<number> {
  return (await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin'))).length;
}

export async function insertUser(db: Db, row: typeof users.$inferInsert) {
  const [created] = await db.insert(users).values(row).returning({ id: users.id });
  return created!;
}
