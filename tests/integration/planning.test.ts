import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createBooking, cancelBooking } from '@/features/bookings/service';
import { dayPlanning, weekPlanning } from '@/features/bookings/planning';
import type { Actor } from '@/server/policies';
import { createTestDb, resetDb } from '../helpers/db';
import { createFactories } from '../helpers/factories';

const { db, pool } = createTestDb();
const make = createFactories(db);
// Monday 2026-01-12, 08:00 in Paris.
const NOW = new Date('2026-01-12T07:00:00Z');

beforeEach(() => resetDb(db));
afterAll(() => pool.end());

const actorOf = (u: { id: string; role: Actor['role'] }): Actor => ({
  id: u.id,
  role: u.role,
  active: true,
});
const as = async (role: Actor['role'] = 'user', name = 'Test User') =>
  actorOf(await make.user({ role, name }));
const book = (
  actor: Actor,
  roomId: string,
  date: string,
  startTime: string,
  endTime: string,
  title = 'Meeting',
) => createBooking(db, actor, { roomId, date, startTime, endTime, title, attendees: 2 }, NOW);

async function setup() {
  const site = await make.site({ name: 'Paris HQ', timezone: 'Europe/Paris' });
  const atlas = await make.room({
    siteId: site.id,
    name: 'Atlas',
    openFrom: '08:00',
    openTo: '18:00',
  });
  const rif = await make.room({ siteId: site.id, name: 'Rif', openFrom: '09:00', openTo: '20:00' });
  return { site, atlas, rif };
}

describe('dayPlanning', () => {
  it('shows the rooms of the site side by side with bookings placed on the grid', async () => {
    const viewer = await as();
    const owner = await as('user', 'Ada Owner');
    const { site, atlas, rif } = await setup();
    await book(owner, atlas.id, '2026-01-13', '10:00', '11:00', 'Design review');
    await book(owner, rif.id, '2026-01-13', '14:00', '15:30');

    const plan = await dayPlanning(db, viewer, { site: site.id, date: '2026-01-13' }, NOW);
    if (!plan.site) throw new Error('expected a site');
    expect(plan.rooms.map((r) => r.name)).toEqual(['Atlas', 'Rif']);
    expect(plan.window).toEqual({ fromMinute: 8 * 60, toMinute: 20 * 60 }); // 08:00 to 20:00
    const [a, r] = plan.rooms;
    expect(a!.bookings).toHaveLength(1);
    expect(a!.bookings[0]).toMatchObject({
      title: 'Design review',
      ownerName: 'Ada Owner',
      editable: false,
    });
    expect(a!.bookings[0]!.topPct).toBeCloseTo((120 / 720) * 100);
    expect(a!.bookings[0]!.heightPct).toBeCloseTo((60 / 720) * 100);
    expect(r!.bookings[0]!.heightPct).toBeCloseTo((90 / 720) * 100);
    expect(plan).toMatchObject({ date: '2026-01-13', previous: '2026-01-12', next: '2026-01-14' });
  });

  it('marks as editable only what the viewer may change', async () => {
    const owner = await as();
    const manager = await as('manager');
    const { site, atlas } = await setup();
    await book(owner, atlas.id, '2026-01-13', '10:00', '11:00');
    const get = async (viewer: Actor) => {
      const plan = await dayPlanning(db, viewer, { site: site.id, date: '2026-01-13' }, NOW);
      return plan.site ? plan.rooms[0]!.bookings[0]!.editable : null;
    };
    expect(await get(owner)).toBe(true);
    expect(await get(manager)).toBe(true);
    expect(await get(await as())).toBe(false);
  });

  it('hides cancelled bookings, other days and inactive rooms', async () => {
    const user = await as();
    const { site, atlas } = await setup();
    await make.room({ siteId: site.id, name: 'Closed', active: false });
    const gone = await book(user, atlas.id, '2026-01-13', '09:00', '10:00');
    await cancelBooking(db, user, { id: gone.id }, NOW);
    await book(user, atlas.id, '2026-01-14', '09:00', '10:00');
    const plan = await dayPlanning(db, user, { site: site.id, date: '2026-01-13' }, NOW);
    if (!plan.site) throw new Error('expected a site');
    expect(plan.rooms.map((r) => r.name)).toEqual(['Atlas', 'Rif']);
    expect(plan.rooms[0]!.bookings).toHaveLength(0);
  });

  it('uses the site time zone for the day boundaries', async () => {
    const user = await as();
    const { site, atlas } = await setup();
    // 23:30Z on the 14th is 00:30 on the 15th in Paris; opening hours allow it via a night room
    await pool.query("update rooms set open_from = '00:00', open_to = '24:00' where id = $1", [
      atlas.id,
    ]);
    await book(user, atlas.id, '2026-01-15', '00:30', '01:30');
    const day14 = await dayPlanning(db, user, { site: site.id, date: '2026-01-14' }, NOW);
    const day15 = await dayPlanning(db, user, { site: site.id, date: '2026-01-15' }, NOW);
    if (!day14.site || !day15.site) throw new Error('expected a site');
    expect(day14.rooms.find((r) => r.name === 'Atlas')!.bookings).toHaveLength(0);
    expect(day15.rooms.find((r) => r.name === 'Atlas')!.bookings).toHaveLength(1);
  });

  it('defaults to the first site and to today, and ignores junk parameters', async () => {
    const user = await as();
    const { site } = await setup();
    const plan = await dayPlanning(db, user, { site: 'nope', date: '2026-02-30' }, NOW);
    if (!plan.site) throw new Error('expected a site');
    expect(plan.site.id).toBe(site.id);
    expect(plan.date).toBe('2026-01-12');
    expect(plan.nowPct).toBeCloseTo((0 / 720) * 100); // 08:00, the top of the window
  });

  it('puts the now line only on today', async () => {
    const user = await as();
    const { site } = await setup();
    const today = await dayPlanning(
      db,
      user,
      { site: site.id, date: '2026-01-12' },
      new Date('2026-01-12T10:00:00Z'),
    );
    const tomorrow = await dayPlanning(
      db,
      user,
      { site: site.id, date: '2026-01-13' },
      new Date('2026-01-12T10:00:00Z'),
    );
    if (!today.site || !tomorrow.site) throw new Error('expected a site');
    expect(today.nowPct).toBeCloseTo((180 / 720) * 100); // 11:00 local
    expect(tomorrow.nowPct).toBeNull();
  });

  it('works with no site at all and refuses deactivated users', async () => {
    const user = await as();
    expect((await dayPlanning(db, user, {}, NOW)).site).toBeNull();
    await expect(dayPlanning(db, { ...user, active: false }, {}, NOW)).rejects.toMatchObject({
      code: 'forbidden',
    });
  });
});

describe('weekPlanning', () => {
  it('shows one room over Monday to Sunday', async () => {
    const user = await as();
    const { atlas } = await setup();
    await book(user, atlas.id, '2026-01-12', '09:00', '10:00', 'Monday one');
    await book(user, atlas.id, '2026-01-14', '15:00', '16:00', 'Wednesday one');
    await book(user, atlas.id, '2026-01-18', '09:00', '10:00', 'Sunday one');
    await book(user, atlas.id, '2026-01-19', '09:00', '10:00', 'Next week');

    const plan = await weekPlanning(db, user, { room: atlas.id, date: '2026-01-15' }, NOW);
    if (!plan.room) throw new Error('expected a room');
    expect(plan.monday).toBe('2026-01-12');
    expect(plan.days.map((d) => d.date)).toEqual([
      '2026-01-12',
      '2026-01-13',
      '2026-01-14',
      '2026-01-15',
      '2026-01-16',
      '2026-01-17',
      '2026-01-18',
    ]);
    expect(plan.days.map((d) => d.bookings.map((b) => b.title))).toEqual([
      ['Monday one'],
      [],
      ['Wednesday one'],
      [],
      [],
      [],
      ['Sunday one'],
    ]);
    expect(plan).toMatchObject({ previous: '2026-01-05', next: '2026-01-19' });
  });

  it('defaults to the first active room and today, and puts the now line on today only', async () => {
    const user = await as();
    const { atlas } = await setup();
    const plan = await weekPlanning(
      db,
      user,
      { room: 'nope', date: 'junk' },
      new Date('2026-01-14T10:00:00Z'),
    );
    if (!plan.room) throw new Error('expected a room');
    expect(plan.room.id).toBe(atlas.id);
    expect(plan.monday).toBe('2026-01-12');
    expect(plan.days.map((d) => d.nowPct !== null)).toEqual([
      false,
      false,
      true,
      false,
      false,
      false,
      false,
    ]);
  });

  it('is empty without rooms', async () => {
    expect((await weekPlanning(db, await as(), {}, NOW)).room).toBeNull();
  });
});
