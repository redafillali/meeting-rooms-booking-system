import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword, login, resolveSession } from '@/features/auth';
import { createTestDb, resetDb } from '../helpers/db';
import { createFactories } from '../helpers/factories';

const { db, pool } = createTestDb();
const make = createFactories(db);
const PASSWORD = 'a long passphrase here';
const t0 = new Date('2026-01-01T09:00:00Z');
const at = (minutes: number) => new Date(t0.getTime() + minutes * 60_000);
const attempt = (email: string, password: string, ip = '10.0.0.1', now = t0) =>
  login(db, { email, password, ip }, now);

beforeEach(() => resetDb(db));
afterAll(() => pool.end());

describe('login', () => {
  it('starts a session for valid credentials, e-mail case-insensitive', async () => {
    const user = await make.user({
      email: 'ada@example.test',
      passwordHash: await hashPassword(PASSWORD),
    });
    const res = await attempt(' ADA@example.test ', PASSWORD);
    expect(res.ok).toBe(true);
    if (res.ok) expect(await resolveSession(db, res.token, at(1))).toMatchObject({ id: user.id });
  });

  it('gives the same error for a wrong password, unknown e-mail, bad input and a deactivated user', async () => {
    await make.user({ email: 'ada@example.test', passwordHash: await hashPassword(PASSWORD) });
    await make.user({
      email: 'off@example.test',
      status: 'deactivated',
      passwordHash: await hashPassword(PASSWORD),
    });
    const results = await Promise.all([
      attempt('ada@example.test', 'wrong password!!', '10.0.0.2'),
      attempt('nobody@example.test', PASSWORD, '10.0.0.3'),
      attempt('not-an-email', PASSWORD, '10.0.0.4'),
      attempt('off@example.test', PASSWORD, '10.0.0.5'),
    ]);
    for (const r of results) expect(r).toEqual({ ok: false, error: 'invalid_credentials' });
  });

  it('works for users without a password (invited, not yet accepted)', async () => {
    await make.user({ email: 'new@example.test' });
    expect(await attempt('new@example.test', PASSWORD)).toEqual({
      ok: false,
      error: 'invalid_credentials',
    });
  });

  it('throttles an account after 5 failures, even with the right password', async () => {
    await make.user({ email: 'ada@example.test', passwordHash: await hashPassword(PASSWORD) });
    for (let i = 0; i < 5; i++)
      await attempt('ada@example.test', 'wrong password!!', `10.0.1.${i}`);
    expect(await attempt('ada@example.test', PASSWORD, '10.0.9.9')).toEqual({
      ok: false,
      error: 'rate_limited',
    });
  });

  it('throttles an IP after 20 failures across accounts', async () => {
    for (let i = 0; i < 20; i++)
      await attempt(`u${i}@example.test`, 'wrong password!!', '10.0.2.2');
    expect(await attempt('fresh@example.test', PASSWORD, '10.0.2.2')).toEqual({
      ok: false,
      error: 'rate_limited',
    });
  });

  it('lifts the throttle after the window and resets on success', async () => {
    await make.user({ email: 'ada@example.test', passwordHash: await hashPassword(PASSWORD) });
    for (let i = 0; i < 5; i++)
      await attempt('ada@example.test', 'wrong password!!', `10.0.3.${i}`);
    expect((await attempt('ada@example.test', PASSWORD, '10.0.9.9', at(16))).ok).toBe(true);
    // success cleared the counter: a failure now is a plain invalid_credentials again
    expect(await attempt('ada@example.test', 'wrong password!!', '10.0.9.9', at(17))).toEqual({
      ok: false,
      error: 'invalid_credentials',
    });
  });
});
