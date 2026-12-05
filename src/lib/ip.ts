import { isIP } from 'node:net';

/**
 * Client IP from X-Forwarded-For, trusting exactly `hops` reverse proxies (S3).
 * Takes the entry the nearest trusted proxy appended, counted from the right, so a
 * value the client put at the left of the header is never used. Falls back to "unknown".
 */
export function clientIp(forwardedFor: string | null, hops: number): string {
  if (hops < 1 || !forwardedFor) return 'unknown';
  const parts = forwardedFor.split(',').map((p) => p.trim());
  const candidate = parts[parts.length - hops];
  return candidate && isIP(candidate) ? candidate : 'unknown';
}
