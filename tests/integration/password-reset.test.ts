import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  confirmPasswordReset,
  hashPassword,
  requestPasswordReset,
  resolveSession,
  ResetError,
  startSession,
  verifyPassword,
} from '@/features/auth';
import type { Mailer } from '@/server/mail';
import { createTestDb, resetDb } from '../helpers/db';
import { createFactories } from '../helpers/factories';

const { db, pool } = createTestDb();
const make = createFactories(db);
const t0 = new Date('2026-01-01T09:00:00Z');
const minutes = (m: number) => new Date(t0.getTime() + m * 60_000);
const OLD = 'the old passphrase here';
const NEW = 'a brand new passphrase';

type Sent = { to: string; subject: string; text: string };
let sent: Sent[] = [];
const mailer: Mailer = async (mail) => {
  sent.push(mail);
};
const deps = { db, mailer, appUrl: 'https://creno.example.test' };
const ask = (email: unknown, ip: string | null = '10.0.0.1', now = t0, locale = 'en') =>
  requestPasswordReset(deps, { email, locale, ip }, now);
const tokenOf = (mail: Sent) => /reset\/([\w-]+)/.exec(mail.text)![1]!;
const confirm = (token: string, password = NEW, now = t0) =>
  confirmPasswordReset(db, { token, password }, now);
const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof ResetError ? e.code : 'other';
  }
  return 'none';
};

beforeEach(async () => {
  sent = [];
  await resetDb(db);
});
afterAll(() => pool.end());

const member = async (extra: Record<string, unknown> = {}) =>
  make.user({ email: 'ada@example.test', passwordHash: await hashPassword(OLD), ...extra });

describe('requestPasswordReset', () => {
  it('e-mails a single-use link in the requested language and stores only a hash', async () => {
    await member();
    await ask(' ADA@example.test ', '10.0.0.1', t0, 'fr');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe('ada@example.test');
    expect(sent[0]!.text).toContain('https://creno.example.test/fr/reset/');
    const { rows } = await pool.query('select token_hash from password_resets');
    expect(rows[0].token_hash).not.toBe(tokenOf(sent[0]!));
  });

  it('stays silent for unknown, deactivated, without a password and malformed requests', async () => {
    await member({ email: 'off@example.test', status: 'deactivated' });
    await make.user({ email: 'invited@example.test' });
    for (const email of [
      'nobody@example.test',
      'off@example.test',
      'invited@example.test',
      'nope',
      42,
    ]) {
      await expect(ask(email)).resolves.toBeUndefined();
    }
    expect(sent).toHaveLength(0);
    expect((await pool.query('select 1 from password_resets')).rowCount).toBe(0);
  });

  it('allows 3 requests per address and IP, then stays silent', async () => {
    await member();
    for (let i = 0; i < 5; i++) await ask('ada@example.test', '10.0.1.1', minutes(i));
    expect(sent).toHaveLength(3);
  });

  it('does not let one IP use up the owner allowance from another IP', async () => {
    await member();
    for (let i = 0; i < 5; i++) await ask('ada@example.test', '66.6.6.6', minutes(i));
    await ask('ada@example.test', '10.0.9.9', minutes(6));
    expect(sent).toHaveLength(4);
    expect(sent[3]!.to).toBe('ada@example.test');
  });

  it('caps one address at 10 requests across many IPs', async () => {
    await member();
    for (let i = 0; i < 12; i++) await ask('ada@example.test', `10.0.4.${i}`, minutes(i));
    expect(sent).toHaveLength(10);
  });

  it('allows 10 requests per IP across addresses, then stays silent', async () => {
    for (let i = 0; i < 12; i++) {
      await make.user({ email: `u${i}@example.test`, passwordHash: await hashPassword(OLD) });
      await ask(`u${i}@example.test`, '10.0.2.2', minutes(i));
    }
    expect(sent).toHaveLength(10);
  });

  it('only the newest link works', async () => {
    await member();
    await ask('ada@example.test', '10.0.3.1', t0);
    await ask('ada@example.test', '10.0.3.1', minutes(1));
    expect(await code(confirm(tokenOf(sent[0]!), NEW, minutes(2)))).toBe('invalid_token');
    expect(await code(confirm(tokenOf(sent[1]!), NEW, minutes(2)))).toBe('none');
  });
});

describe('confirmPasswordReset', () => {
  const requested = async () => {
    const user = await member();
    await ask('ada@example.test');
    return { user, token: tokenOf(sent[0]!) };
  };

  it('changes the password and signs the user out everywhere', async () => {
    const { user, token } = await requested();
    const session = await startSession(db, user.id, t0);
    await confirm(token, NEW, minutes(5));
    const { rows } = await pool.query('select password_hash from users where id = $1', [user.id]);
    expect(await verifyPassword(rows[0].password_hash, NEW)).toBe(true);
    expect(await verifyPassword(rows[0].password_hash, OLD)).toBe(false);
    expect(await resolveSession(db, session, minutes(6))).toBeNull();
  });

  it('works once only, and parallel attempts yield a single success', async () => {
    const { token } = await requested();
    const results = await Promise.all(Array.from({ length: 5 }, () => code(confirm(token))));
    expect(results.filter((r) => r === 'none')).toHaveLength(1);
    expect(results.filter((r) => r === 'invalid_token')).toHaveLength(4);
  });

  it('expires after one hour', async () => {
    const { token } = await requested();
    expect(await code(confirm(token, NEW, minutes(61)))).toBe('invalid_token');
  });

  it('answers alike for an unknown token', async () => {
    expect(await code(confirm('x'.repeat(43)))).toBe('invalid_token');
  });

  it('rejects weak passwords and bad input without consuming the link', async () => {
    const { token } = await requested();
    expect(await code(confirm(token, 'short'))).toBe('weak_password');
    expect(await code(confirm(token, 'password1234'))).toBe('weak_password');
    expect(await code(confirm('short'))).toBe('invalid_input');
    expect(await code(confirm(token))).toBe('none');
  });

  it('refuses a link when the account was deactivated meanwhile', async () => {
    const { user, token } = await requested();
    await pool.query("update users set status = 'deactivated' where id = $1", [user.id]);
    expect(await code(confirm(token))).toBe('invalid_token');
  });
});
