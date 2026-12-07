import { ROLES } from '@/lib/constants';

type Role = (typeof ROLES)[number];

/** Every permission in the system. The only place roles are compared (DRY rule 3). */
export const PERMISSIONS = [
  'users:list',
  'users:invite',
  'users:change_role',
  'users:deactivate',
  'rooms:view',
  'sites:manage',
  'equipment:manage',
  'rooms:manage',
  'settings:manage',
  'audit:view',
  'bookings:create',
  'bookings:update_own',
  'bookings:cancel_own',
  'bookings:update_any',
  'bookings:cancel_any',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const own: Permission[] = [
  'rooms:view',
  'bookings:create',
  'bookings:update_own',
  'bookings:cancel_own',
];
const anyBooking: Permission[] = ['bookings:update_any', 'bookings:cancel_any'];

/** The role/permission matrix, as data. */
const MATRIX: Record<Role, ReadonlySet<Permission>> = {
  admin: new Set(PERMISSIONS),
  manager: new Set<Permission>([...own, ...anyBooking, 'rooms:manage', 'equipment:manage']),
  user: new Set<Permission>(own),
};

export type Actor = { id: string; role: Role; active: boolean };

/** Deactivated accounts hold no permission, whatever their role. */
export function can(actor: Actor, permission: Permission): boolean {
  return actor.active && MATRIX[actor.role].has(permission);
}

export function canUpdateBooking(actor: Actor, booking: { ownerId: string }): boolean {
  return actor.id === booking.ownerId
    ? can(actor, 'bookings:update_own')
    : can(actor, 'bookings:update_any');
}

export function canCancelBooking(actor: Actor, booking: { ownerId: string }): boolean {
  return actor.id === booking.ownerId
    ? can(actor, 'bookings:cancel_own')
    : can(actor, 'bookings:cancel_any');
}
