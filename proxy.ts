import jwt from 'jsonwebtoken';
import { NextRequest, NextResponse } from 'next/server';
import { getJwtSecret } from '@/lib/jwt-secret';

function redirectToLogin(request: NextRequest, clearCookie = false) {
  const response = NextResponse.redirect(new URL('/', request.url));
  if (clearCookie) response.cookies.delete('token');
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === '/') return NextResponse.next();

  const token = request.cookies.get('token')?.value;
  if (!token) return redirectToLogin(request);

  let claims: string | jwt.JwtPayload;
  try {
    claims = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
  } catch {
    return redirectToLogin(request, true);
  }

  if (
    typeof claims === 'string' ||
    typeof claims.id !== 'number' ||
    !Number.isSafeInteger(claims.id) ||
    (claims.role !== 'admin' && claims.role !== 'teacher')
  ) {
    return redirectToLogin(request, true);
  }

  if (claims.role === 'teacher' && pathname !== '/attendance') {
    return NextResponse.redirect(new URL('/attendance', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
