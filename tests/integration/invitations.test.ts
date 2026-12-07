import nodemailer from 'nodemailer';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { resolveSession, startSession, verifyPassword } from '@/features/auth';
import { acceptInvitation, InvitationError, inviteUser } from '@/features/users/invitations';
import { createMailer, type Mailer } from '@/server/mail';
import type { Actor } from '@/server/policies';
import { createTestDb, resetDb } from '../helpers/db';
import { createFactories } from '../helpers/factories';

const { db, pool } = createTestDb();
const make = createFactories(db);
const t0 = new Date('2026-01-01T09:00:00Z');
const hours = (h: number) => new Date(t0.getTime() + h * 3_600_000);
const PASSWORD = 'a long passphrase here';

type Sent = { to: string; subject: string; text: string };
let sent: Sent[] = [];
const transport = nodemailer.createTransport({ jsonTransport: true });
const mailer: Mailer = async (mail) => {
  const info = await createMailer(transport, 'creno@example.test')(mail);
  void info;
  sent.push(mail);
};
const deps = { db, mailer, appUrl: 'https://creno.example.test' };

beforeEach(async () => {
  sent = [];
  await resetDb(db);
});
afterAll(() => pool.end());

const adminActor = async (): Promise<Actor> => {
  const u = await make.user({ role: 'admin' });
  return { id: u.id, role: 'admin', active: true };
};
const tokenOf = (mail: Sent) => /invitation\/([\w-]+)/.exec(mail.text)![1]!;
const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof InvitationError ? e.code : 'other';
  }
  return 'none';
};
const accept = (token: string, extra: Record<string, unknown> = {}, now = t0) =>
  acceptInvitation(db, { token, name: 'Bea', password: PASSWORD, locale: 'fr', ...extra }, now);

describe('inviteUser', () => {
  it('stores only a hash and e-mails a link in the requested language', async () => {
    const admin = await adminActor();
    await inviteUser(
      deps,
      admin,
      { email: ' New@Example.test ', role: 'manager', locale: 'fr' },
      t0,
    );

    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe('new@example.test');
    expect(sent[0]!.subject).toContain('Invitation');
    expect(sent[0]!.text).toContain('https://creno.example.test/fr/invitation/');
    const token = tokenOf(sent[0]!);
    const { rows } = await pool.query('select token_hash, role from invitations');
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).not.toBe(token);
    expect(rows[0].role).toBe('manager');
  });

  it('is limited to people allowed to invite', async () => {
    const user = await make.user({ role: 'user' });
    const input = { email: 'x@example.test', role: 'user', locale: 'en' };
    const actor: Actor = { id: user.id, role: 'user', active: true };
    expect(await code(inviteUser(deps, actor, input))).toBe('forbidden');
    expect(await code(inviteUser(deps, { ...actor, role: 'admin', active: false }, input))).toBe(
      'forbidden',
    );
    expect(sent).toHaveLength(0);
  });

  it('refuses existing accounts and bad input', async () => {
    const admin = await adminActor();
    await make.user({ email: 'taken@example.test' });
    expect(
      await code(
        inviteUser(deps, admin, { email: 'TAKEN@example.test', role: 'user', locale: 'en' }),
      ),
    ).toBe('email_taken');
    expect(await code(inviteUser(deps, admin, { email: 'nope', role: 'user', locale: 'en' }))).toBe(
      'invalid_input',
    );
    expect(
      await code(inviteUser(deps, admin, { email: 'a@example.test', role: 'root', locale: 'en' })),
    ).toBe('invalid_input');
  });

  it('replaces an open invitation: only the newest link works', async () => {
    const admin = await adminActor();
    const input = { email: 'new@example.test', role: 'user', locale: 'en' };
    await inviteUser(deps, admin, input, t0);
    await inviteUser(deps, admin, input, hours(1));
    expect(await code(accept(tokenOf(sent[0]!), {}, hours(2)))).toBe('invalid_token');
    expect(await code(accept(tokenOf(sent[1]!), {}, hours(2)))).toBe('none');
  });
});

describe('acceptInvitation', () => {
  const invite = async (role: 'admin' | 'manager' | 'user' = 'user') => {
    await inviteUser(
      deps,
      await adminActor(),
      { email: 'bea@example.test', role, locale: 'fr' },
      t0,
    );
    return tokenOf(sent[0]!);
  };

  it('creates the account with the invited role, an argon2id hash and the chosen locale', async () => {
    const token = await invite('manager');
    const { id } = await accept(token, {}, hours(1));
    const { rows } = await pool.query(
      'select email, name, role, locale, password_hash from users where id = $1',
      [id],
    );
    expect(rows[0]).toMatchObject({
      email: 'bea@example.test',
      name: 'Bea',
      role: 'manager',
      locale: 'fr',
    });
    expect(await verifyPassword(rows[0].password_hash, PASSWORD)).toBe(true);
    const session = await startSession(db, id, hours(1));
    expect(await resolveSession(db, session, hours(1))).toMatchObject({ id, role: 'manager' });
  });

  it('works once only', async () => {
    const token = await invite();
    await accept(token);
    expect(await code(accept(token))).toBe('invalid_token');
  });

  it('lets exactly one of several parallel acceptances win', async () => {
    const token = await invite();
    const results = await Promise.all(Array.from({ length: 5 }, () => code(accept(token))));
    expect(results.filter((r) => r === 'none')).toHaveLength(1);
    expect(results.filter((r) => r === 'invalid_token')).toHaveLength(4);
    expect(
      (await pool.query('select 1 from users where email = $1', ['bea@example.test'])).rowCount,
    ).toBe(1);
  });

  it('expires after 72 hours', async () => {
    const token = await invite();
    expect(await code(accept(token, {}, hours(73)))).toBe('invalid_token');
  });

  it('gives the same answer for an unknown token as for a used or expired one', async () => {
    expect(await code(accept('x'.repeat(43)))).toBe('invalid_token');
  });

  it('rejects weak passwords without consuming the invitation', async () => {
    const token = await invite();
    expect(await code(accept(token, { password: 'short' }))).toBe('weak_password');
    expect(await code(accept(token))).toBe('none');
  });

  it.each([
    ['demoted', "update users set role = 'user' where id = $1"],
    ['deactivated', "update users set status = 'deactivated' where id = $1"],
  ])('is void once the inviter is %s', async (_n, sql) => {
    const admin = await adminActor();
    await inviteUser(deps, admin, { email: 'bea@example.test', role: 'admin', locale: 'en' }, t0);
    await pool.query(sql, [admin.id]);
    expect(await code(accept(tokenOf(sent[0]!)))).toBe('invalid_token');
    expect(
      (await pool.query('select 1 from users where email = $1', ['bea@example.test'])).rowCount,
    ).toBe(0);
  });

  it('rejects bad input', async () => {
    expect(await code(accept('short'))).toBe('invalid_input');
    expect(await code(accept('x'.repeat(43), { name: '  ' }))).toBe('invalid_input');
  });

  it('does not create a duplicate when the address got an account meanwhile', async () => {
    const token = await invite();
    await make.user({ email: 'bea@example.test' });
    expect(await code(accept(token))).toBe('email_taken');
    expect((await pool.query('select used_at from invitations')).rows[0].used_at).toBeNull();
  });
});
