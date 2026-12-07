import { describe, expect, it } from 'vitest';
import { smtpTransportOptions } from '@/server/mail';

const base = { SMTP_HOST: 'smtp.example.test', SMTP_ALLOW_PLAINTEXT: false } as const;
const auth = { SMTP_USER: 'u', SMTP_PASSWORD: 'p' };

describe('smtpTransportOptions', () => {
  it('allows plaintext only for credential-less development (Mailpit)', () => {
    expect(
      smtpTransportOptions({ ...base, NODE_ENV: 'development', SMTP_PORT: 1025 }),
    ).not.toHaveProperty('requireTLS');
  });

  it.each([
    ['production without credentials', { NODE_ENV: 'production' as const }],
    ['development with credentials', { NODE_ENV: 'development' as const, ...auth }],
    ['production with credentials', { NODE_ENV: 'production' as const, ...auth }],
  ])('requires TLS for %s', (_n, extra) => {
    expect(smtpTransportOptions({ ...base, SMTP_PORT: 587, ...extra })).toMatchObject({
      requireTLS: true,
    });
  });

  it('uses implicit TLS on 465 without requireTLS', () => {
    const o = smtpTransportOptions({ ...base, NODE_ENV: 'production', SMTP_PORT: 465 });
    expect(o).toMatchObject({ secure: true });
    expect(o).not.toHaveProperty('requireTLS');
  });

  it('honours the explicit plaintext opt-out, even in production', () => {
    const o = smtpTransportOptions({
      ...base,
      NODE_ENV: 'production',
      SMTP_PORT: 25,
      SMTP_ALLOW_PLAINTEXT: true,
    });
    expect(o).not.toHaveProperty('requireTLS');
  });

  it('passes credentials through', () => {
    expect(
      smtpTransportOptions({ ...base, NODE_ENV: 'production', SMTP_PORT: 587, ...auth }),
    ).toMatchObject({ auth: { user: 'u', pass: 'p' } });
  });
});
