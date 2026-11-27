import { NextRequest, NextResponse } from 'next/server';
import { COOKIE_NAME, verifySessionToken } from '@/lib/session';

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith('/api/auth/')) return NextResponse.next();

  try {
    const authenticated = await verifySessionToken(request.cookies.get(COOKIE_NAME)?.value);

    if (pathname === '/login') {
      return authenticated
        ? NextResponse.redirect(new URL('/', request.url))
        : NextResponse.next();
    }

    if (authenticated) return NextResponse.next();

    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { success: false, error: { code: 'UNAUTHORIZED', message: 'Sign in to the dashboard.' } },
        { status: 401 },
      );
    }

    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  } catch {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'CONFIG_ERROR',
            message: 'Dashboard authentication is not configured on the server.',
          },
        },
        { status: 500 },
      );
    }
    return NextResponse.next();
  }
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
