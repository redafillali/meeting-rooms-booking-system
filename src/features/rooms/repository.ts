import { asc, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '@/server/db/client';
import {
  bookings,
  bookingSeries,
  equipment,
  roomEquipment,
  rooms,
  sites,
} from '@/server/db/schema';

// ---- sites ----
export const listSites = (db: Db) => db.select().from(sites).orderBy(asc(sites.name));

export async function findSite(db: Db, id: string) {
  const [row] = await db.select().from(sites).where(eq(sites.id, id));
  return row;
}

export async function insertSite(db: Db, row: typeof sites.$inferInsert) {
  const [created] = await db.insert(sites).values(row).returning({ id: sites.id });
  return created!;
}

export async function updateSite(db: Db, id: string, row: Partial<typeof sites.$inferInsert>) {
  await db.update(sites).set(row).where(eq(sites.id, id));
}

export async function deleteSite(db: Db, id: string) {
  await db.delete(sites).where(eq(sites.id, id));
}

export async function countRoomsInSite(db: Db, siteId: string): Promise<number> {
  return (await db.select({ id: rooms.id }).from(rooms).where(eq(rooms.siteId, siteId))).length;
}

// ---- equipment ----
export const listEquipment = (db: Db) => db.select().from(equipment).orderBy(asc(equipment.name));

export async function findEquipment(db: Db, id: string) {
  const [row] = await db.select().from(equipment).where(eq(equipment.id, id));
  return row;
}

export async function insertEquipment(db: Db, name: string) {
  const [created] = await db.insert(equipment).values({ name }).returning({ id: equipment.id });
  return created!;
}

export async function renameEquipment(db: Db, id: string, name: string) {
  await db.update(equipment).set({ name }).where(eq(equipment.id, id));
}

export async function deleteEquipment(db: Db, id: string) {
  await db.delete(equipment).where(eq(equipment.id, id));
}

export async function countExistingEquipment(db: Db, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  return (await db.select({ id: equipment.id }).from(equipment).where(inArray(equipment.id, ids)))
    .length;
}

// ---- rooms ----
export async function listRooms(db: Db) {
  const rows = await db
    .select({
      id: rooms.id,
      name: rooms.name,
      capacity: rooms.capacity,
      floor: rooms.floor,
      active: rooms.active,
      openFrom: rooms.openFrom,
      openTo: rooms.openTo,
      siteId: rooms.siteId,
      siteName: sites.name,
      timezone: sites.timezone,
    })
    .from(rooms)
    .innerJoin(sites, eq(sites.id, rooms.siteId))
    .orderBy(asc(sites.name), asc(rooms.name));
  const links = await db.select().from(roomEquipment);
  const names = new Map((await listEquipment(db)).map((e) => [e.id, e.name]));
  return rows.map((r) => ({
    ...r,
    equipment: links
      .filter((l) => l.roomId === r.id)
      .map((l) => names.get(l.equipmentId) ?? '')
      .filter(Boolean)
      .sort(),
  }));
}

export async function findRoom(db: Db, id: string) {
  const [row] = await db.select().from(rooms).where(eq(rooms.id, id));
  if (!row) return undefined;
  const links = await db
    .select({ equipmentId: roomEquipment.equipmentId })
    .from(roomEquipment)
    .where(eq(roomEquipment.roomId, id));
  return { ...row, equipmentIds: links.map((l) => l.equipmentId) };
}

type RoomRow = Omit<typeof rooms.$inferInsert, 'id'>;

export async function insertRoom(db: Db, row: RoomRow) {
  const [created] = await db.insert(rooms).values(row).returning({ id: rooms.id });
  return created!;
}

export async function updateRoom(db: Db, id: string, row: RoomRow) {
  await db.update(rooms).set(row).where(eq(rooms.id, id));
}

export async function setRoomEquipment(db: Db, roomId: string, equipmentIds: string[]) {
  await db.delete(roomEquipment).where(eq(roomEquipment.roomId, roomId));
  if (equipmentIds.length > 0) {
    await db
      .insert(roomEquipment)
      .values(equipmentIds.map((equipmentId) => ({ roomId, equipmentId })));
  }
}

/** Bookings and recurring series both keep a room from being deleted. */
export async function countBookingsInRoom(db: Db, roomId: string): Promise<number> {
  const [b] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(bookings)
    .where(eq(bookings.roomId, roomId));
  const [s] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(bookingSeries)
    .where(eq(bookingSeries.roomId, roomId));
  return (b?.n ?? 0) + (s?.n ?? 0);
}

export async function deleteRoom(db: Db, id: string) {
  await db.delete(rooms).where(eq(rooms.id, id));
}

export async function deactivateRoom(db: Db, id: string) {
  await db.update(rooms).set({ active: false }).where(eq(rooms.id, id));
}
