export const INVITATION_TTL_HOURS = 72;

export function invitationExpiry(now: Date): Date {
  return new Date(now.getTime() + INVITATION_TTL_HOURS * 3_600_000);
}

/** One answer for unknown, used and expired tokens, so a token reveals nothing (S3, S4). */
export function isInvitationUsable(
  inv: { usedAt: Date | null; expiresAt: Date },
  now: Date,
): boolean {
  return inv.usedAt === null && inv.expiresAt > now;
}
