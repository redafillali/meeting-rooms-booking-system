import { and, eq, sql } from 'drizzle-orm';
import { createDb } from '@/server/db/client';
import { equipment, roomEquipment, rooms, sites, users } from '@/server/db/schema';

const { db, pool } = createDb();

// Passwords are set by the invitation flow (P3-4); demo users have none yet.
const demoUsers = [
  { email: 'admin@demo.test', name: 'Demo Admin', role: 'admin' },
  { email: 'manager@demo.test', name: 'Demo Manager', role: 'manager' },
  { email: 'user@demo.test', name: 'Demo User', role: 'user' },
] as const;

const equipmentNames = ['Projector', 'Whiteboard', 'Video conferencing', 'Phone'];

const demoRooms = [
  {
    name: 'Atlas',
    capacity: 12,
    floor: '1',
    items: ['Projector', 'Whiteboard', 'Video conferencing'],
  },
  { name: 'Souss', capacity: 6, floor: '1', items: ['Whiteboard'] },
  { name: 'Rif', capacity: 4, floor: '2', items: ['Phone'] },
];

await db.transaction(async (tx) => {
  for (const u of demoUsers) {
    // Unique index is on lower(email), so match the same expression.
    const [found] = await tx
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${u.email}`);
    if (!found) await tx.insert(users).values(u);
  }

  let [site] = await tx.select().from(sites).where(eq(sites.name, 'Demo Site'));
  site ??= (
    await tx
      .insert(sites)
      .values({ name: 'Demo Site', timezone: 'Africa/Casablanca', address: '1 Demo Street' })
      .returning()
  )[0]!;

  await tx
    .insert(equipment)
    .values(equipmentNames.map((name) => ({ name })))
    .onConflictDoNothing();
  const allEquipment = await tx.select().from(equipment);

  for (const r of demoRooms) {
    let [room] = await tx
      .select()
      .from(rooms)
      .where(and(eq(rooms.siteId, site.id), eq(rooms.name, r.name)));
    room ??= (
      await tx
        .insert(rooms)
        .values({ siteId: site.id, name: r.name, capacity: r.capacity, floor: r.floor })
        .returning()
    )[0]!;
    const links = allEquipment
      .filter((e) => r.items.includes(e.name))
      .map((e) => ({ roomId: room.id, equipmentId: e.id }));
    if (links.length) await tx.insert(roomEquipment).values(links).onConflictDoNothing();
  }
});

await pool.end();
console.log('seed complete');
