import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createEquipment,
  createRoom,
  createSite,
  deleteEquipment,
  deleteSite,
  getRoom,
  listRooms,
  listSites,
  removeRoom,
  renameEquipment,
  RoomsError,
  updateRoom,
  updateSite,
} from '@/features/rooms/administration';
import type { Actor } from '@/server/policies';
import { period } from '../helpers/factories';
import { createTestDb, resetDb } from '../helpers/db';
import { createFactories } from '../helpers/factories';

const { db, pool } = createTestDb();
const make = createFactories(db);

beforeEach(() => resetDb(db));
afterAll(() => pool.end());

const actorOf = (u: { id: string; role: Actor['role'] }): Actor => ({
  id: u.id,
  role: u.role,
  active: true,
});
const as = async (role: Actor['role']) => actorOf(await make.user({ role }));
const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof RoomsError ? e.code : 'other';
  }
  return 'none';
};
const roomInput = (siteId: string, extra: Record<string, unknown> = {}) => ({
  siteId,
  name: 'Atlas',
  capacity: 8,
  openFrom: '08:00',
  openTo: '19:00',
  active: true,
  equipmentIds: [],
  rules: {},
  ...extra,
});
const audit = async () =>
  (await pool.query('select action, entity, details from audit_log order by at')).rows;

describe('permissions', () => {
  it('lets everyone signed in view, only admins manage sites, admins and managers the rest', async () => {
    const [admin, manager, user] = [await as('admin'), await as('manager'), await as('user')];
    const site = await createSite(db, admin, { name: 'HQ', timezone: 'UTC' });
    for (const a of [admin, manager, user]) expect(await listSites(db, a)).toHaveLength(1);

    expect(await code(createSite(db, manager, { name: 'X', timezone: 'UTC' }))).toBe('forbidden');
    expect(await code(createEquipment(db, user, { name: 'Projector' }))).toBe('forbidden');
    expect(await code(createRoom(db, user, roomInput(site.id)))).toBe('forbidden');
    expect(await code(createEquipment(db, manager, { name: 'Projector' }))).toBe('none');
    expect(await code(createRoom(db, manager, roomInput(site.id)))).toBe('none');
  });

  it('rechecks the actor on fresh data and refuses deactivated accounts', async () => {
    const admin = await as('admin');
    await pool.query("update users set status = 'deactivated' where id = $1", [admin.id]);
    expect(await code(createSite(db, admin, { name: 'HQ', timezone: 'UTC' }))).toBe('forbidden');
    expect(
      await code(createSite(db, { ...admin, active: false }, { name: 'HQ', timezone: 'UTC' })),
    ).toBe('forbidden');
  });
});

describe('sites', () => {
  it('creates, updates, lists and trims', async () => {
    const admin = await as('admin');
    const { id } = await createSite(db, admin, {
      name: '  Casablanca HQ ',
      timezone: 'Africa/Casablanca',
      address: ' 1 Rue X ',
    });
    await updateSite(db, admin, { id, name: 'Casablanca', timezone: 'Africa/Casablanca' });
    const [site] = await listSites(db, admin);
    expect(site).toMatchObject({
      name: 'Casablanca',
      timezone: 'Africa/Casablanca',
      address: null,
    });
  });

  it('rejects duplicate names (case-insensitive), bad zones and unknown ids', async () => {
    const admin = await as('admin');
    await createSite(db, admin, { name: 'HQ', timezone: 'UTC' });
    expect(await code(createSite(db, admin, { name: 'hq', timezone: 'UTC' }))).toBe('name_taken');
    expect(await code(createSite(db, admin, { name: 'B', timezone: 'Nowhere/Land' }))).toBe(
      'invalid_input',
    );
    expect(
      await code(
        updateSite(db, admin, {
          id: '00000000-0000-4000-8000-000000000000',
          name: 'B',
          timezone: 'UTC',
        }),
      ),
    ).toBe('not_found');
  });

  it('refuses deleting a site that has rooms, and audits a real deletion', async () => {
    const admin = await as('admin');
    const { id } = await createSite(db, admin, { name: 'HQ', timezone: 'UTC' });
    const room = await createRoom(db, admin, roomInput(id));
    expect(await code(deleteSite(db, admin, { id }))).toBe('site_has_rooms');
    await removeRoom(db, admin, { id: room.id });
    await deleteSite(db, admin, { id });
    expect((await audit()).map((a) => a.action)).toEqual(['room.deleted', 'site.deleted']);
  });
});

describe('equipment', () => {
  it('creates, renames, rejects duplicates and deletes with an audit entry', async () => {
    const manager = await as('manager');
    const { id } = await createEquipment(db, manager, { name: 'Projector' });
    expect(await code(createEquipment(db, manager, { name: 'PROJECTOR' }))).toBe('name_taken');
    await renameEquipment(db, manager, { id, name: 'Video projector' });
    await deleteEquipment(db, manager, { id });
    expect(await code(deleteEquipment(db, manager, { id }))).toBe('not_found');
    expect(await audit()).toEqual([
      { action: 'equipment.deleted', entity: 'equipment', details: { name: 'Video projector' } },
    ]);
  });

  it('removes the equipment from rooms that had it', async () => {
    const admin = await as('admin');
    const site = await createSite(db, admin, { name: 'HQ', timezone: 'UTC' });
    const tv = await createEquipment(db, admin, { name: 'TV' });
    const room = await createRoom(db, admin, roomInput(site.id, { equipmentIds: [tv.id] }));
    await deleteEquipment(db, admin, { id: tv.id });
    expect((await getRoom(db, admin, { id: room.id })).equipmentIds).toEqual([]);
  });
});

describe('rooms', () => {
  it('creates a room with equipment, hours and rules, and reads it back for the form', async () => {
    const admin = await as('admin');
    const site = await createSite(db, admin, { name: 'HQ', timezone: 'UTC' });
    const [a, b] = [
      await createEquipment(db, admin, { name: 'TV' }),
      await createEquipment(db, admin, { name: 'Phone' }),
    ];
    const { id } = await createRoom(
      db,
      admin,
      roomInput(site.id, {
        equipmentIds: [a.id, b.id, a.id],
        openTo: '24:00',
        floor: '2',
        rules: { maxDurationMinutes: '120', minNoticeMinutes: 30 },
      }),
    );
    const room = await getRoom(db, admin, { id });
    expect(room).toMatchObject({
      name: 'Atlas',
      capacity: 8,
      floor: '2',
      openFrom: '08:00',
      openTo: '24:00',
      active: true,
    });
    expect([...room.equipmentIds].sort()).toEqual([a.id, b.id].sort());
    expect(room.rules).toEqual({
      minDurationMinutes: 15,
      maxDurationMinutes: 120,
      minNoticeMinutes: 30,
      maxAdvanceDays: 90,
    });
    expect((await listRooms(db, admin))[0]).toMatchObject({
      siteName: 'HQ',
      equipment: ['Phone', 'TV'],
    });
  });

  it('tolerates rooms saved without rules', async () => {
    const admin = await as('admin');
    const room = await make.room();
    expect((await getRoom(db, admin, { id: room.id })).rules.maxDurationMinutes).toBe(240);
  });

  it('updates fields and replaces the equipment set', async () => {
    const admin = await as('admin');
    const site = await createSite(db, admin, { name: 'HQ', timezone: 'UTC' });
    const tv = await createEquipment(db, admin, { name: 'TV' });
    const { id } = await createRoom(db, admin, roomInput(site.id, { equipmentIds: [tv.id] }));
    await updateRoom(db, admin, {
      id,
      ...roomInput(site.id, { name: 'Atlas 2', capacity: 12, active: false }),
    });
    expect(await getRoom(db, admin, { id })).toMatchObject({
      name: 'Atlas 2',
      capacity: 12,
      active: false,
      equipmentIds: [],
    });
  });

  it('audits taking a room out of service and back, whichever way it is done', async () => {
    const admin = await as('admin');
    const site = await createSite(db, admin, { name: 'HQ', timezone: 'UTC' });
    const { id } = await createRoom(db, admin, roomInput(site.id));
    await updateRoom(db, admin, { id, ...roomInput(site.id, { active: true, capacity: 10 }) });
    await updateRoom(db, admin, { id, ...roomInput(site.id, { active: false }) });
    await updateRoom(db, admin, { id, ...roomInput(site.id, { active: true }) });
    expect((await audit()).map((a) => a.action)).toEqual(['room.deactivated', 'room.reactivated']);
  });

  it('rejects bad references, duplicate names in a site and unknown rooms', async () => {
    const admin = await as('admin');
    const site = await createSite(db, admin, { name: 'HQ', timezone: 'UTC' });
    const other = await createSite(db, admin, { name: 'Branch', timezone: 'UTC' });
    const unknown = '00000000-0000-4000-8000-000000000000';
    expect(await code(createRoom(db, admin, roomInput(unknown)))).toBe('invalid_input');
    expect(await code(createRoom(db, admin, roomInput(site.id, { equipmentIds: [unknown] })))).toBe(
      'invalid_input',
    );
    expect(
      await code(createRoom(db, admin, roomInput(site.id, { openFrom: '19:00', openTo: '08:00' }))),
    ).toBe('invalid_input');

    await createRoom(db, admin, roomInput(site.id));
    expect(await code(createRoom(db, admin, roomInput(site.id, { name: 'ATLAS' })))).toBe(
      'name_taken',
    );
    expect(await code(createRoom(db, admin, roomInput(other.id)))).toBe('none');
    expect(await code(updateRoom(db, admin, { id: unknown, ...roomInput(site.id) }))).toBe(
      'not_found',
    );
    expect(await code(getRoom(db, admin, { id: unknown }))).toBe('not_found');
  });

  it('a failed update changes nothing (transaction)', async () => {
    const admin = await as('admin');
    const site = await createSite(db, admin, { name: 'HQ', timezone: 'UTC' });
    const tv = await createEquipment(db, admin, { name: 'TV' });
    const { id } = await createRoom(db, admin, roomInput(site.id, { equipmentIds: [tv.id] }));
    await createRoom(db, admin, roomInput(site.id, { name: 'Rif' }));
    expect(
      await code(
        updateRoom(db, admin, { id, ...roomInput(site.id, { name: 'Rif', equipmentIds: [] }) }),
      ),
    ).toBe('name_taken');
    expect(await getRoom(db, admin, { id })).toMatchObject({
      name: 'Atlas',
      equipmentIds: [tv.id],
    });
  });

  it('deletes an unused room and audits it', async () => {
    const admin = await as('admin');
    const site = await createSite(db, admin, { name: 'HQ', timezone: 'UTC' });
    const { id } = await createRoom(db, admin, roomInput(site.id));
    expect(await removeRoom(db, admin, { id })).toBe('deleted');
    expect(await listRooms(db, admin)).toHaveLength(0);
    expect(await audit()).toEqual([
      { action: 'room.deleted', entity: 'room', details: { name: 'Atlas' } },
    ]);
  });

  it('deactivates instead of deleting a room that has bookings, and keeps its history', async () => {
    const admin = await as('admin');
    const room = await make.room();
    await make.booking({
      roomId: room.id,
      period: period('2026-03-02T09:00:00Z', '2026-03-02T10:00:00Z'),
    });
    expect(await removeRoom(db, admin, { id: room.id })).toBe('deactivated');
    expect((await getRoom(db, admin, { id: room.id })).active).toBe(false);
    expect((await pool.query('select 1 from bookings')).rowCount).toBe(1);
    expect((await audit())[0]).toMatchObject({ action: 'room.deactivated' });
  });

  it('also keeps a room that only has a recurring series', async () => {
    const admin = await as('admin');
    const room = await make.room();
    const owner = await make.user();
    await pool.query(
      "insert into booking_series (room_id, owner_id, rrule, starts_on) values ($1, $2, 'FREQ=DAILY;COUNT=2', now())",
      [room.id, owner.id],
    );
    expect(await removeRoom(db, admin, { id: room.id })).toBe('deactivated');
  });
});
