export const LOGIN_WINDOW_MINUTES = 15;
export const MAX_FAILURES_PER_ACCOUNT = 5;
export const MAX_FAILURES_PER_IP = 20;

export const emailKey = (email: string) => `email:${email}`;
export const ipKey = (ip: string) => `ip:${ip}`;

export function isLimited(failuresForAccount: number, failuresForIp: number): boolean {
  return failuresForAccount >= MAX_FAILURES_PER_ACCOUNT || failuresForIp >= MAX_FAILURES_PER_IP;
}
