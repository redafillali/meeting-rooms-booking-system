export const RESET_TTL_MINUTES = 60;
/**
 * Requests counted over the login window (S3). The tight limit is per (address, IP) so a
 * stranger cannot use up the owner's allowance; the address ceiling only bounds mail volume.
 */
export const MAX_RESETS_PER_PAIR = 3;
export const MAX_RESETS_PER_EMAIL = 10;
export const MAX_RESETS_PER_IP = 10;

export const resetExpiry = (now: Date) => new Date(now.getTime() + RESET_TTL_MINUTES * 60_000);

export function isResetUsable(r: { usedAt: Date | null; expiresAt: Date }, now: Date): boolean {
  return r.usedAt === null && r.expiresAt > now;
}

export function resetLimits(email: string, ip: string | null) {
  return [
    ...(ip ? [{ key: `reset-pair:${email}|${ip}`, max: MAX_RESETS_PER_PAIR }] : []),
    { key: `reset-email:${email}`, max: MAX_RESETS_PER_EMAIL },
    ...(ip ? [{ key: `reset-ip:${ip}`, max: MAX_RESETS_PER_IP }] : []),
  ];
}
