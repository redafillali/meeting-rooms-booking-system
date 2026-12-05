import { describe, expect, it } from 'vitest';
import { clientIp } from '@/lib/ip';

describe('clientIp', () => {
  it.each([
    ['one proxy, one entry', '203.0.113.5', 1, '203.0.113.5'],
    ['ignores a spoofed left entry', '1.2.3.4, 203.0.113.5', 1, '203.0.113.5'],
    ['two trusted proxies', '203.0.113.5, 10.0.0.2', 2, '203.0.113.5'],
    ['ipv6', '2001:db8::1', 1, '2001:db8::1'],
    ['missing header', null, 1, 'unknown'],
    ['no trusted proxy', '203.0.113.5', 0, 'unknown'],
    ['fewer entries than hops', '203.0.113.5', 3, 'unknown'],
    ['garbage value', 'not-an-ip', 1, 'unknown'],
  ])('%s', (_n, header, hops, expected) => expect(clientIp(header, hops)).toBe(expected));
});
