import { describe, expect, it } from 'vitest';
import {
  can,
  canCancelBooking,
  canUpdateBooking,
  PERMISSIONS,
  type Actor,
  type Permission,
} from '@/server/policies';

const actor = (role: Actor['role'], active = true): Actor => ({ id: `${role}-1`, role, active });

// Written out by hand, independently of the implementation: [permission, admin, manager, user].
const expected: [Permission, boolean, boolean, boolean][] = [
  ['users:list', true, false, false],
  ['users:invite', true, false, false],
  ['users:change_role', true, false, false],
  ['users:deactivate', true, false, false],
  ['rooms:view', true, true, true],
  ['sites:manage', true, false, false],
  ['equipment:manage', true, true, false],
  ['rooms:manage', true, true, false],
  ['settings:manage', true, false, false],
  ['audit:view', true, false, false],
  ['bookings:create', true, true, true],
  ['bookings:update_own', true, true, true],
  ['bookings:cancel_own', true, true, true],
  ['bookings:update_any', true, true, false],
  ['bookings:cancel_any', true, true, false],
];

describe('permission matrix', () => {
  it('covers every permission exactly once', () => {
    expect(expected.map((r) => r[0]).sort()).toEqual([...PERMISSIONS].sort());
  });

  it.each(expected)('%s -> admin %s, manager %s, user %s', (perm, admin, manager, user) => {
    expect(can(actor('admin'), perm)).toBe(admin);
    expect(can(actor('manager'), perm)).toBe(manager);
    expect(can(actor('user'), perm)).toBe(user);
  });

  it.each(PERMISSIONS)('denies %s to a deactivated admin', (perm) => {
    expect(can(actor('admin', false), perm)).toBe(false);
  });
});

describe('booking ownership', () => {
  const mine = { ownerId: 'user-1' };
  const theirs = { ownerId: 'someone-else' };

  it('lets a user change only their own bookings', () => {
    expect(canUpdateBooking(actor('user'), mine)).toBe(true);
    expect(canCancelBooking(actor('user'), mine)).toBe(true);
    expect(canUpdateBooking(actor('user'), theirs)).toBe(false);
    expect(canCancelBooking(actor('user'), theirs)).toBe(false);
  });

  it('lets managers and admins change any booking', () => {
    for (const role of ['manager', 'admin'] as const) {
      expect(canUpdateBooking(actor(role), theirs)).toBe(true);
      expect(canCancelBooking(actor(role), theirs)).toBe(true);
    }
  });

  it('blocks a deactivated owner', () => {
    expect(canCancelBooking(actor('user', false), mine)).toBe(false);
  });
});
