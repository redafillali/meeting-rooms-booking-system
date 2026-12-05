import { describe, expect, it } from 'vitest';
import { parseConfig } from '@/server/config';

const valid = {
  APP_URL: 'http://localhost:3000',
  DATABASE_URL: 'postgres://u:p@db:5432/creno',
  AUTH_SECRET: 'x'.repeat(16) + 'Zq8!vL2#mR9@tY4$',
  SMTP_HOST: 'mailpit',
  SMTP_PORT: '1025',
  SMTP_FROM: 'creno@example.test',
  TRUSTED_PROXY_HOPS: '1',
};

describe('parseConfig', () => {
  it('accepts a valid environment and coerces the port', () => {
    expect(parseConfig(valid).SMTP_PORT).toBe(1025);
  });

  it.each([
    ['AUTH_SECRET', { AUTH_SECRET: 'short' }],
    ['AUTH_SECRET', { AUTH_SECRET: 'change-me'.repeat(5) }],
    ['APP_URL', { APP_URL: 'nope' }],
    ['DATABASE_URL', { DATABASE_URL: 'mysql://x' }],
  ])('rejects invalid %s without leaking values', (key, patch) => {
    expect(() => parseConfig({ ...valid, ...patch })).toThrow(key);
    expect(() => parseConfig({ ...valid, ...patch })).not.toThrow(/short|mysql/);
  });

  it('requires TRUSTED_PROXY_HOPS to be set explicitly', () => {
    const rest: Record<string, string> = { ...valid };
    delete rest.TRUSTED_PROXY_HOPS;
    expect(() => parseConfig(rest)).toThrow('TRUSTED_PROXY_HOPS');
  });

  it('rejects a missing variable', () => {
    const rest: Record<string, string> = { ...valid };
    delete rest.SMTP_HOST;
    expect(() => parseConfig(rest)).toThrow('SMTP_HOST');
  });
});
