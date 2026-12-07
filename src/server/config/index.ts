import { z } from 'zod';

const WEAK_SECRETS = ['changeme', 'change-me', 'secret', 'password'];

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_URL: z.url(),
  DATABASE_URL: z.string().startsWith('postgres'),
  AUTH_SECRET: z
    .string()
    .min(32, 'AUTH_SECRET must be at least 32 characters')
    .refine((v) => !WEAK_SECRETS.some((w) => v.toLowerCase().includes(w)), 'AUTH_SECRET is weak'),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().positive(),
  SMTP_FROM: z.email(),
  // Both or neither: Mailpit in development needs no login.
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASSWORD: z.string().min(1).optional(),
  /** Explicit opt-out of TLS for a trusted internal relay. Never needed with a public provider. */
  SMTP_ALLOW_PLAINTEXT: z.stringbool().default(false),
  /**
   * Reverse proxies in front of the app that append to X-Forwarded-For. Required, no default:
   * a wrong guess lets clients choose their own address. Use 0 only when no proxy is in front.
   */
  TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).max(5),
});

export type Config = z.infer<typeof envSchema>;

export function parseConfig(env: Record<string, string | undefined>): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    // Names of invalid keys only: values may be secrets.
    const keys = [...new Set(result.error.issues.map((i) => i.path.join('.')))].join(', ');
    throw new Error(`Invalid environment configuration: ${keys}`);
  }
  return result.data;
}

let cached: Config | undefined;

/** The only place that reads process.env. Fails fast on first access. */
export function getConfig(): Config {
  cached ??= parseConfig(process.env);
  return cached;
}
