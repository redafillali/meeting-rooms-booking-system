export const RESET_TTL_MINUTES = 60;
/** Requests counted per address and per IP over the login window (S3). */
export const MAX_RESETS_PER_EMAIL = 3;
export const MAX_RESETS_PER_IP = 10;

export const resetExpiry = (now: Date) => new Date(now.getTime() + RESET_TTL_MINUTES * 60_000);

export function isResetUsable(r: { usedAt: Date | null; expiresAt: Date }, now: Date): boolean {
  return r.usedAt === null && r.expiresAt > now;
}

export function resetLimits(email: string, ip: string | null) {
  return [
    { key: `reset-email:${email}`, max: MAX_RESETS_PER_EMAIL },
    ...(ip ? [{ key: `reset-ip:${ip}`, max: MAX_RESETS_PER_IP }] : []),
  ];
}
