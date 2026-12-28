import { NextResponse, type NextRequest } from 'next/server';
const INVITE = /^\/c\/[a-z0-9-]{3,40}$/;
/** Content Security Policy with a fresh nonce per page: injected scripts cannot run. */
export function proxy(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV === 'development';
  const csp = `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self'${dev ? ' ws:' : ''}; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'${dev ? '' : '; upgrade-insecure-requests'}`;
  const headers = new Headers(req.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set('content-security-policy', csp);
  // An invitation opened without a session: remember where it led, so signing up ends in that community.
  if (INVITE.test(req.nextUrl.pathname) && !req.cookies.has('nx_session')) res.cookies.set('nx_next', req.nextUrl.pathname, { path: '/', maxAge: 3600, sameSite: 'lax', secure: req.nextUrl.protocol === 'https:' });
  if (process.env.APP_URL?.startsWith('https://')) res.headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  return res;
}
export const config = { matcher: ['/((?!api|_next/static|_next/image|icon.png|apple-icon.png|brand/|manifest.webmanifest|sw.js|offline.html|healthz).*)'] };
