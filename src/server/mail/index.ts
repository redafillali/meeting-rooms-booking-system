import nodemailer, { type Transporter } from 'nodemailer';
import { getConfig } from '@/server/config';

type Mail = { to: string; subject: string; text: string };
export type Mailer = (mail: Mail) => Promise<void>;

/** Plain text only: nothing to escape (S11). The transport is injectable for tests. */
export function createMailer(transport: Transporter, from: string): Mailer {
  return async (mail) => {
    await transport.sendMail({ from, ...mail });
  };
}

type SmtpSettings = Pick<
  ReturnType<typeof getConfig>,
  'NODE_ENV' | 'SMTP_HOST' | 'SMTP_PORT' | 'SMTP_USER' | 'SMTP_PASSWORD' | 'SMTP_ALLOW_PLAINTEXT'
>;

/**
 * Port 465 is implicit TLS. Otherwise TLS is mandatory (requireTLS), so a network attacker
 * cannot strip STARTTLS and read credentials or links. Plaintext is allowed only in
 * development without credentials (Mailpit) or by explicit opt-in.
 */
export function smtpTransportOptions(c: SmtpSettings) {
  const auth =
    c.SMTP_USER && c.SMTP_PASSWORD ? { user: c.SMTP_USER, pass: c.SMTP_PASSWORD } : undefined;
  const secure = c.SMTP_PORT === 465;
  const plaintextOk = c.SMTP_ALLOW_PLAINTEXT || (c.NODE_ENV !== 'production' && !auth);
  return {
    host: c.SMTP_HOST,
    port: c.SMTP_PORT,
    secure,
    ...(!secure && !plaintextOk ? { requireTLS: true } : {}),
    ...(auth ? { auth } : {}),
  };
}

let shared: Mailer | undefined;

export function getMailer(): Mailer {
  if (!shared) {
    const c = getConfig();
    shared = createMailer(nodemailer.createTransport(smtpTransportOptions(c)), c.SMTP_FROM);
  }
  return shared;
}
