import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getJwtSecret } from '@/lib/auth';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';

const DUMMY_PASSWORD_HASH = '$2b$12$JbuQnplcatyeZzyksCBTkejRZ6WX8rD89KcbCIl0/ECowTH/ZBF2u';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, message: 'Invalid login request.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json(
      { success: false, message: 'Invalid login request.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { username, password } = body as { username?: unknown; password?: unknown };
  if (
    typeof username !== 'string' ||
    username.trim().length === 0 ||
    username.trim().length > 50 ||
    typeof password !== 'string' ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    return NextResponse.json(
      { success: false, message: 'Invalid login request.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const user = await prisma.user.findUnique({
    where: { username: username.trim() },
    select: { user_id: true, password_hash: true, role: true, is_active: true },
  });
  const passwordMatches = await bcrypt.compare(password, user?.password_hash ?? DUMMY_PASSWORD_HASH);

  if (!user?.is_active || !passwordMatches) {
    return NextResponse.json(
      { success: false, message: 'Invalid username or password.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const token = jwt.sign(
    { id: user.user_id, role: user.role },
    getJwtSecret(),
    { expiresIn: SESSION_MAX_AGE_SECONDS, algorithm: 'HS256' }
  );

  const cookieStore = await cookies();
  cookieStore.set('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  return NextResponse.json(
    { success: true, role: user.role },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
