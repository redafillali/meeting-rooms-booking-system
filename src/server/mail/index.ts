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

let shared: Mailer | undefined;

export function getMailer(): Mailer {
  if (!shared) {
    const c = getConfig();
    const auth =
      c.SMTP_USER && c.SMTP_PASSWORD ? { user: c.SMTP_USER, pass: c.SMTP_PASSWORD } : undefined;
    shared = createMailer(
      nodemailer.createTransport({
        host: c.SMTP_HOST,
        port: c.SMTP_PORT,
        // Port 465 is implicit TLS; other ports upgrade with STARTTLS when offered.
        secure: c.SMTP_PORT === 465,
        ...(auth ? { auth } : {}),
      }),
      c.SMTP_FROM,
    );
  }
  return shared;
}
