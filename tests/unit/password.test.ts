import { describe, expect, it } from 'vitest';
import { checkPassword } from '@/features/auth/domain/password';

describe('checkPassword', () => {
  it.each([
    ['short', ['too_short']],
    ['elevenchars', ['too_short']],
    ['twelvechars!', []],
    ['Password1234', ['too_common']],
    ['a long passphrase with spaces', []],
    ['aaaaaaaaaaaa', []], // no composition rules (S1)
  ])('%s', (pw, expected) => expect(checkPassword(pw)).toEqual(expected));

  it('counts characters, not bytes', () => {
    expect(checkPassword('\u00e9'.repeat(12))).toEqual([]); // 12 chars
  });
});
