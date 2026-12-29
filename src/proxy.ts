import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, accessMode, sessionValid } from './server/auth';

/** Runs before every page and API call. Without a valid sign-in, no data leaves the server. */
export function proxy(request: NextRequest) {
  const mode = accessMode();
  if (mode === 'open') return NextResponse.next();
  if (mode === 'closed') {
    return new NextResponse('Prism is locked. Set APP_PASSWORD, or VERCEL_LOGIN_ONLY=yes, then deploy again.', { status: 503 });
  }
  const { pathname } = request.nextUrl;
  if (pathname === '/login' || pathname === '/api/login') return NextResponse.next();
  if (sessionValid(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  return NextResponse.redirect(new URL('/login', request.url));
}

// The icons and app name are public, because phones ask for them without signing in
export const config = { matcher: ['/((?!_next/static|_next/image|icon\\.svg$|apple-icon\\.png$|manifest\\.webmanifest$|prism-(?:192|512|maskable)\\.png$).*)'] };
