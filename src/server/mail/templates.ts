import { createTranslator } from 'next-intl';
import type { LOCALES } from '@/lib/constants';
import en from '../../../messages/en.json';
import fr from '../../../messages/fr.json';

const MESSAGES = { en, fr };

/** Subject and body from the message files, so mail text is translated like the UI (S11: plain text). */
export function renderMail(
  locale: (typeof LOCALES)[number],
  key: 'invitation' | 'passwordReset',
  vars: Record<string, string | number>,
): { subject: string; text: string } {
  const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: `Mail.${key}` });
  return { subject: t('subject'), text: t('body', vars) };
}
