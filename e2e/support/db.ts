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
