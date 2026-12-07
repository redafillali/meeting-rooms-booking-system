import { loadActor } from '@/features/users';
import type { Db } from '@/server/db/client';
import { insertAudit } from '@/server/audit';
import { can, type Actor, type Permission } from '@/server/policies';
import * as repo from './repository';
import { idSchema } from '@/lib/schemas';
import { equipmentSchema, roomRulesSchema, roomSchema, siteSchema } from './schemas';

export class RoomsError extends Error {
  constructor(
    readonly code: 'forbidden' | 'invalid_input' | 'not_found' | 'name_taken' | 'site_has_rooms',
  ) {
    super(code);
  }
}

/** Mutations check the permission on fresh data too: the actor came from an earlier read. */
async function authorize(db: Db, actor: Actor, permission: Permission) {
  if (!can(actor, permission)) throw new RoomsError('forbidden');
  const current = await loadActor(db, actor.id);
  if (!current || !can(current, permission)) throw new RoomsError('forbidden');
}

function requireView(actor: Actor) {
  if (!can(actor, 'rooms:view')) throw new RoomsError('forbidden');
}

/** Unique-index violations become a domain error instead of a 500. */
async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    const code = (e as { cause?: { code?: string } }).cause?.code;
    if (code === '23505') throw new RoomsError('name_taken');
    throw e;
  }
}

const parse = <T>(
  schema: { safeParse: (v: unknown) => { success: boolean; data?: T } },
  v: unknown,
) => {
  const r = schema.safeParse(v);
  if (!r.success) throw new RoomsError('invalid_input');
  return r.data as T;
};

// ---- sites ----
export async function listSites(db: Db, actor: Actor) {
  requireView(actor);
  return repo.listSites(db);
}

export async function createSite(db: Db, actor: Actor, input: unknown): Promise<{ id: string }> {
  await authorize(db, actor, 'sites:manage');
  const data = parse(siteSchema, input);
  return guarded(() => repo.insertSite(db, data));
}

export async function updateSite(db: Db, actor: Actor, input: unknown): Promise<void> {
  await authorize(db, actor, 'sites:manage');
  const { id } = parse(idSchema, input);
  const data = parse(siteSchema, input);
  if (!(await repo.findSite(db, id))) throw new RoomsError('not_found');
  await guarded(() => repo.updateSite(db, id, data));
}

export async function deleteSite(db: Db, actor: Actor, input: unknown): Promise<void> {
  await authorize(db, actor, 'sites:manage');
  const { id } = parse(idSchema, input);
  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const site = await repo.findSite(t, id);
    if (!site) throw new RoomsError('not_found');
    if ((await repo.countRoomsInSite(t, id)) > 0) throw new RoomsError('site_has_rooms');
    await repo.deleteSite(t, id);
    await insertAudit(t, {
      actorId: actor.id,
      action: 'site.deleted',
      entity: 'site',
      entityId: id,
      details: { name: site.name },
    });
  });
}

// ---- equipment ----
export async function listEquipment(db: Db, actor: Actor) {
  requireView(actor);
  return repo.listEquipment(db);
}

export async function createEquipment(
  db: Db,
  actor: Actor,
  input: unknown,
): Promise<{ id: string }> {
  await authorize(db, actor, 'equipment:manage');
  const { name } = parse(equipmentSchema, input);
  return guarded(() => repo.insertEquipment(db, name));
}

export async function renameEquipment(db: Db, actor: Actor, input: unknown): Promise<void> {
  await authorize(db, actor, 'equipment:manage');
  const { id } = parse(idSchema, input);
  const { name } = parse(equipmentSchema, input);
  if (!(await repo.findEquipment(db, id))) throw new RoomsError('not_found');
  await guarded(() => repo.renameEquipment(db, id, name));
}

export async function deleteEquipment(db: Db, actor: Actor, input: unknown): Promise<void> {
  await authorize(db, actor, 'equipment:manage');
  const { id } = parse(idSchema, input);
  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const item = await repo.findEquipment(t, id);
    if (!item) throw new RoomsError('not_found');
    await repo.deleteEquipment(t, id); // room_equipment rows go with it
    await insertAudit(t, {
      actorId: actor.id,
      action: 'equipment.deleted',
      entity: 'equipment',
      entityId: id,
      details: { name: item.name },
    });
  });
}

// ---- rooms ----
export async function listRooms(db: Db, actor: Actor) {
  requireView(actor);
  return repo.listRooms(db);
}

/** A room as the edit form needs it: hours as HH:MM, rules always complete. */
export async function getRoom(db: Db, actor: Actor, input: unknown) {
  requireView(actor);
  const { id } = parse(idSchema, input);
  const room = await repo.findRoom(db, id);
  if (!room) throw new RoomsError('not_found');
  return {
    ...room,
    openFrom: room.openFrom.slice(0, 5),
    openTo: room.openTo.slice(0, 5),
    rules: roomRulesSchema.parse(room.rules ?? {}),
  };
}

async function checkReferences(db: Db, data: { siteId: string; equipmentIds: string[] }) {
  if (!(await repo.findSite(db, data.siteId))) throw new RoomsError('invalid_input');
  const unique = [...new Set(data.equipmentIds)];
  if ((await repo.countExistingEquipment(db, unique)) !== unique.length) {
    throw new RoomsError('invalid_input');
  }
  return unique;
}

export async function createRoom(db: Db, actor: Actor, input: unknown): Promise<{ id: string }> {
  await authorize(db, actor, 'rooms:manage');
  const { equipmentIds, ...data } = parse(roomSchema, input);
  return guarded(() =>
    db.transaction(async (tx) => {
      const t = tx as unknown as Db;
      const ids = await checkReferences(t, { siteId: data.siteId, equipmentIds });
      const created = await repo.insertRoom(t, data);
      await repo.setRoomEquipment(t, created.id, ids);
      return created;
    }),
  );
}

export async function updateRoom(db: Db, actor: Actor, input: unknown): Promise<void> {
  await authorize(db, actor, 'rooms:manage');
  const { id } = parse(idSchema, input);
  const { equipmentIds, ...data } = parse(roomSchema, input);
  await guarded(() =>
    db.transaction(async (tx) => {
      const t = tx as unknown as Db;
      const existing = await repo.findRoom(t, id);
      if (!existing) throw new RoomsError('not_found');
      const ids = await checkReferences(t, { siteId: data.siteId, equipmentIds });
      await repo.updateRoom(t, id, data);
      await repo.setRoomEquipment(t, id, ids);
      // Same trail as removeRoom: taking a room out of service, or back in, is always recorded.
      if (existing.active !== data.active) {
        await insertAudit(t, {
          actorId: actor.id,
          action: data.active ? 'room.reactivated' : 'room.deactivated',
          entity: 'room',
          entityId: id,
          details: { name: data.name },
        });
      }
    }),
  );
}

/** A room with bookings is deactivated instead of deleted, so its history stays intact. */
export async function removeRoom(
  db: Db,
  actor: Actor,
  input: unknown,
): Promise<'deleted' | 'deactivated'> {
  await authorize(db, actor, 'rooms:manage');
  const { id } = parse(idSchema, input);
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const room = await repo.findRoom(t, id);
    if (!room) throw new RoomsError('not_found');
    const keepHistory = (await repo.countBookingsInRoom(t, id)) > 0;
    if (keepHistory) await repo.deactivateRoom(t, id);
    else await repo.deleteRoom(t, id);
    await insertAudit(t, {
      actorId: actor.id,
      action: keepHistory ? 'room.deactivated' : 'room.deleted',
      entity: 'room',
      entityId: id,
      details: { name: room.name },
    });
    return keepHistory ? 'deactivated' : 'deleted';
  });
}
