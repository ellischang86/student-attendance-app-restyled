import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getJwtSecret } from '@/lib/jwt-secret';

export { getJwtSecret } from '@/lib/jwt-secret';

export type SessionUser = {
  id: number;
  role: 'admin' | 'teacher';
};

/**
 * Reads the token and checks the account is still active, so role and account
 * changes take effect without waiting for the token to expire.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;

  if (!token) return null;

  const secret = getJwtSecret();
  let decoded: string | jwt.JwtPayload;
  try {
    decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
  } catch {
    return null;
  }

  if (
    typeof decoded === 'string' ||
    typeof decoded.id !== 'number' ||
    !Number.isSafeInteger(decoded.id)
  ) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { user_id: decoded.id },
    select: { user_id: true, role: true, is_active: true },
  });

  if (!user?.is_active) return null;

  return { id: user.user_id, role: user.role };
}

type AuthResult =
  | { user: SessionUser; error?: undefined }
  | { user?: undefined; error: NextResponse };

/**
 * Use at the top of any API route that requires a logged-in user
 * (any role). Usage:
 *
 *   const auth = await requireAuth();
 *   if (auth.error) return auth.error;
 *   const user = auth.user;
 */
export async function requireAuth(): Promise<AuthResult> {
  const user = await getSessionUser();

  if (!user) {
    return {
      error: NextResponse.json(
        { success: false, message: 'You must be logged in.' },
        { status: 401 }
      ),
    };
  }

  return { user };
}

/**
 * Use at the top of any API route that should only be reachable by admins
 * (mirrors the role check already used for /events pages).
 */
export async function requireAdmin(): Promise<AuthResult> {
  const auth = await requireAuth();
  if (auth.error) return auth;

  if (auth.user.role !== 'admin') {
    return {
      error: NextResponse.json(
        { success: false, message: 'Admins only.' },
        { status: 403 }
      ),
    };
  }

  return auth;
}
