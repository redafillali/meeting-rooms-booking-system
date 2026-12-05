import { isIP } from 'node:net';

/**
 * Client IP from X-Forwarded-For, trusting exactly `hops` reverse proxies (S3).
 * Takes the entry the nearest trusted proxy appended, counted from the right, so a
 * value the client put at the left of the header is never used. Returns null when it cannot be determined.
 */
export function clientIp(forwardedFor: string | null, hops: number): string | null {
  if (hops < 1 || !forwardedFor) return null;
  const parts = forwardedFor.split(',').map((p) => p.trim());
  const candidate = parts[parts.length - hops];
  return candidate && isIP(candidate) ? candidate : null;
}
