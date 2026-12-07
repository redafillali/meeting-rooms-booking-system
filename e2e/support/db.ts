import argon2 from 'argon2';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export const ADMIN = {
  email: 'ada@example.test',
  name: 'Ada Admin',
  password: 'a long passphrase here',
};

export async function addUser(u: {
  email: string;
  name: string;
  role: 'admin' | 'manager' | 'user';
  password: string;
  status?: 'active' | 'deactivated';
}) {
  const hash = await argon2.hash(u.password, { type: argon2.argon2id });
  await pool.query(
    'insert into users (email, name, role, status, password_hash) values ($1, $2, $3, $4, $5)',
    [u.email, u.name, u.role, u.status ?? 'active', hash],
  );
}

/** Empties every table (the audit log guard is lifted for cleanup only) and adds the admin. */
export async function resetDatabase() {
  await pool.query('alter table audit_log disable trigger audit_log_no_truncate');
  await pool.query(`
    do $$
    declare t text;
    begin
      for t in select tablename from pg_tables where schemaname = 'public'
      loop
        execute format('truncate table %I restart identity cascade', t);
      end loop;
    end $$;
  `);
  await pool.query('alter table audit_log enable trigger audit_log_no_truncate');
  await addUser({ ...ADMIN, role: 'admin' });
}

export async function userRow(email: string) {
  const { rows } = await pool.query('select role, status from users where email = $1', [email]);
  return rows[0] as { role: string; status: string } | undefined;
}

export async function sessionCount(email: string) {
  const { rows } = await pool.query(
    'select count(*)::int as n from sessions s join users u on u.id = s.user_id where u.email = $1',
    [email],
  );
  return rows[0].n as number;
}

export async function auditActions() {
  const { rows } = await pool.query('select action from audit_log order by at');
  return rows.map((r) => r.action as string);
}

export async function addSite(name: string, timezone = 'UTC') {
  const { rows } = await pool.query(
    'insert into sites (name, timezone) values ($1, $2) returning id',
    [name, timezone],
  );
  return rows[0].id as string;
}

export async function addEquipment(name: string) {
  const { rows } = await pool.query('insert into equipment (name) values ($1) returning id', [
    name,
  ]);
  return rows[0].id as string;
}

export async function addRoom(
  siteId: string,
  name: string,
  capacity = 8,
  hours: { openFrom: string; openTo: string } = { openFrom: '08:00', openTo: '19:00' },
) {
  const { rows } = await pool.query(
    'insert into rooms (site_id, name, capacity, open_from, open_to) values ($1, $2, $3, $4, $5) returning id',
    [siteId, name, capacity, hours.openFrom, hours.openTo],
  );
  return rows[0].id as string;
}

/** A booking at exact UTC instants, for rooms on a UTC site. */
export async function addBookingAt(
  roomId: string,
  ownerEmail: string,
  startIso: string,
  endIso: string,
  title = 'Existing booking',
) {
  const { rows } = await pool.query(
    `insert into bookings (room_id, owner_id, title, period)
     select $1, id, $4, tstzrange($2::timestamptz, $3::timestamptz) from users where email = $5
     returning id`,
    [roomId, startIso, endIso, title, ownerEmail],
  );
  return rows[0].id as string;
}

export async function bookingTitles(status = 'confirmed') {
  const { rows } = await pool.query(
    'select title from bookings where status = $1 order by lower(period)',
    [status],
  );
  return rows.map((r) => r.title as string);
}

export async function outboxTypes() {
  const { rows } = await pool.query(
    'select type from notification_outbox order by created_at, type',
  );
  return rows.map((r) => r.type as string);
}

export async function addBooking(roomId: string, ownerEmail: string) {
  await pool.query(
    `insert into bookings (room_id, owner_id, title, period)
     select $1, id, 'Weekly sync', tstzrange('2030-01-07 09:00+00', '2030-01-07 10:00+00')
     from users where email = $2`,
    [roomId, ownerEmail],
  );
}

export async function roomRow(name: string) {
  const { rows } = await pool.query('select active from rooms where name = $1', [name]);
  return rows[0] as { active: boolean } | undefined;
}
