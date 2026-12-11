import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';

export type SessionUser = {
  id: number;
  role: 'admin' | 'teacher';
  iat?: number;
  exp?: number;
};

/**
 * Reads the `token` cookie and verifies it. Returns null if missing/invalid
 * instead of throwing, so callers can decide how to respond.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;

  if (!token) return null;

  try {
    const user = jwt.verify(token, process.env.JWT_SECRET as string) as SessionUser;
    return user;
  } catch {
    return null;
  }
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
