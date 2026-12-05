export const MIN_PASSWORD_LENGTH = 12;

// ponytail: tiny built-in list; swap for a bundled top-10k file if breach checks matter more.
// cspell:disable
const COMMON = new Set([
  'password1234',
  'passwordpassword',
  '123456789012',
  '1234567890123',
  'qwertyuiop12',
  'qwertyuiopasdf',
  'iloveyou1234',
  'administrator',
  'changemechangeme',
  'welcome12345',
  'letmein123456',
  'azertyuiop12',
]);
// cspell:enable

export type PasswordViolation = 'too_short' | 'too_common';

/** S1: length and a common-password check, no composition rules. */
export function checkPassword(password: string): PasswordViolation[] {
  const out: PasswordViolation[] = [];
  if ([...password].length < MIN_PASSWORD_LENGTH) out.push('too_short');
  if (COMMON.has(password.toLowerCase())) out.push('too_common');
  return out;
}
