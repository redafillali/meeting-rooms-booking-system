import createIntlMiddleware from 'next-intl/middleware';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/features/auth/domain/sessions';
import { routing } from '@/i18n/routing';

const intl = createIntlMiddleware(routing);

// Reachable without a session. The real check happens server-side; this is a fast redirect.
const PUBLIC_PREFIXES = ['/login', '/invitation', '/reset', '/setup'];

const LOCALE_PATH = new RegExp(`^/(${routing.locales.join('|')})(/.*)?$`);

const isPublic = (path: string) =>
  PUBLIC_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));

function contentSecurityPolicy(nonce: string, dev: boolean) {
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // Dev tooling injects inline styles, and a nonce would make browsers ignore 'unsafe-inline'.
    dev ? `style-src 'self' 'unsafe-inline'` : `style-src 'self' 'nonce-${nonce}'`,
    // Planning grids position bookings with style attributes (top, height). A nonce cannot
    // cover attributes, and attributes cannot run script, so only they get 'unsafe-inline'.
    `style-src-attr 'unsafe-inline'`,
    `img-src 'self' data:`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ');
}

// S14: security headers on every response, nonce-based CSP.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const dev = process.env.NODE_ENV !== 'production';
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce, dev);

  let response: NextResponse;
  if (pathname.startsWith('/api/')) {
    response = NextResponse.next();
  } else {
    const match = LOCALE_PATH.exec(pathname);
    if (match && !isPublic(match[2] ?? '/') && !request.cookies.has(SESSION_COOKIE)) {
      return NextResponse.redirect(new URL(`/${match[1]}/login`, request.url));
    }
    // Next reads the nonce from the CSP request header to tag its own scripts.
    const headers = new Headers(request.headers);
    headers.set('x-nonce', nonce);
    headers.set('Content-Security-Policy', csp);
    response = intl(new NextRequest(request, { headers }));
  }

  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (!dev)
    response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  return response;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
