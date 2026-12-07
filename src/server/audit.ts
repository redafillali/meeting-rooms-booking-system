import type { Db } from '@/server/db/client';
import { auditLog } from '@/server/db/schema';

/** S8: the one writer of the append-only audit trail (role changes, deletions, deactivations). */
export async function insertAudit(
  db: Db,
  row: {
    actorId: string;
    action: string;
    entity: string;
    entityId: string;
    details?: Record<string, unknown>;
  },
) {
  await db.insert(auditLog).values({ ...row, details: row.details ?? {} });
}
