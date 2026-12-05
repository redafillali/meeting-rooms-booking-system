export const LOGIN_WINDOW_MINUTES = 15;
/** Per (account, IP): bounds guessing from one place without letting a stranger lock the owner out. */
export const MAX_FAILURES_PER_PAIR = 5;
/** Per account across all IPs: a high ceiling against distributed guessing. */
export const MAX_FAILURES_PER_ACCOUNT = 50;
export const MAX_FAILURES_PER_IP = 20;

export const emailKey = (email: string) => `email:${email}`;
export const ipKey = (ip: string) => `ip:${ip}`;
export const pairKey = (email: string, ip: string) => `pair:${email}|${ip}`;

/**
 * Without a known IP, the IP and pair limits are skipped: folding every such client into one
 * shared bucket would let anyone lock all of them out. The account ceiling still applies.
 */
export function loginLimits(email: string, ip: string | null) {
  return [
    ...(ip ? [{ key: pairKey(email, ip), max: MAX_FAILURES_PER_PAIR }] : []),
    { key: emailKey(email), max: MAX_FAILURES_PER_ACCOUNT },
    ...(ip ? [{ key: ipKey(ip), max: MAX_FAILURES_PER_IP }] : []),
  ];
}
